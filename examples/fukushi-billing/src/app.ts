import type { DatabaseSync } from 'node:sqlite';
import { createApp, HttpError, json, readJson, type Ctx } from './lib/httpApp';
import { accessLog, cors, rateLimit, requestId, securityHeaders } from './lib/middleware';
import { createAuth } from './lib/authApi';
import { hashPassword } from './lib/passwordHash';
import { parseOrThrow, queryObject, v } from './lib/validateInput';
import { serveStatic } from './lib/staticFiles';
import { encodeShiftJis, stringifyCsv } from './lib/csv';
import { hiraganaToKatakana, halfKanaToFull } from './lib/kana';
import { maskTail } from './lib/fieldCrypto';
import { toWareki } from './lib/wareki';
import { transaction, withActor } from './lib/sqliteDb';
import { buildBilling, monthBounds, type Master, type RecipientInfo } from './billing';
import { ascii, createRowIssues, dateCell, digitsCell, pick, readTable as readTableRaw, TableImportError, text as str } from './lib/tableImport';
import { normalizeCert, type Pii } from './pii';
import { userStore, type Role } from './repos';

export type AppConfig = { db: DatabaseSync; jwtSecret: string; pii: Pii; now?: () => Date; publicDir?: string; log?: (l: Record<string, unknown>) => void; rate?: { global?: number }; maxUploadBytes?: number };

const userOf = (c: Ctx) => c.state.user as { id: string; email: string; role: Role };
const uid = (c: Ctx) => Number(userOf(c).id);
const needAdmin = (c: Ctx) => { if (userOf(c).role !== 'admin') throw new HttpError(403, 'この操作を行う権限がありません', 'forbidden'); };
const actorOf = (c: Ctx) => `user:${userOf(c).id}`;
const isoDate = v.string({ pattern: /^\d{4}-\d{2}-\d{2}$/ });
const month = v.string({ pattern: /^\d{4}-(0[1-9]|1[0-2])$/ });
const certCell = (c: Parameters<typeof digitsCell>[0]) => digitsCell(c, 10);
/** アップロードのバイト列を行にする。読めないファイルは 422。 */
const readTable = (bytes: Uint8Array) => {
  try { return readTableRaw(bytes); } catch (e) { if (e instanceof TableImportError) throw new HttpError(422, e.message, e.code); throw e; }
};
const kanaNorm = (s: string) => hiraganaToKatakana(halfKanaToFull(s.normalize('NFKC'))).replace(/\s+/g, '');

type RecipientRow = { id: number; cert_idx: string; cert_enc: string; name_enc: string; kana_enc: string; kana_initial: string; birth_enc: string; municipality: string; decision_from: string; decision_to: string; copay_limit_yen: number; status: 'active' | 'ended'; version: number };

export function buildApp(cfg: AppConfig) {
  const { db, pii } = cfg;
  const now = cfg.now ?? (() => new Date());
  const users = userStore(db);
  const auth = createAuth({ users, jwtSecret: cfg.jwtSecret, issuer: 'fukushi-billing', allowRegistration: false, now: () => now().getTime() });
  const maxUpload = cfg.maxUploadBytes ?? 10_000_000;
  const log = (c: Ctx, action: 'view' | 'export' | 'import' | 'search', recipientId: number | null, detail?: string) =>
    db.prepare('INSERT INTO access_log (user_id, action, recipient_id, detail, at) VALUES (?, ?, ?, ?, ?)').run(uid(c), action, recipientId, detail ?? null, now().toISOString());

  const app = createApp({ onError: (e) => console.error(e) });
  app.use(requestId());
  app.use(accessLog(cfg.log));
  app.use(securityHeaders({ hsts: true, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }));
  app.use(cors({ origins: [] }));
  app.use(async (c, next) => { // 取り込み用のファイル以外は小さく。大きいボディは読む前に断る
    const limit = c.url.pathname.endsWith('/import') ? maxUpload : 200_000;
    if (Number(c.req.headers.get('content-length') ?? 0) > limit) throw new HttpError(413, 'ファイルが大きすぎます', 'payload_too_large');
    return next();
  });
  app.use(rateLimit({ limit: cfg.rate?.global ?? 600, windowMs: 60_000 }));
  app.use(serveStatic(cfg.publicDir ?? 'dist/public'));
  app.use(async (c, next) => (c.url.pathname.startsWith('/api/') && c.url.pathname !== '/api/auth/login' ? auth.authenticate()(c, next) : next()));
  // 一括取り込み・出力は重いので、職員ごとに回数を制限する
  const heavy = rateLimit({ limit: 20, windowMs: 60_000, key: (c) => `heavy:${(c.state.user as { id: string } | undefined)?.id ?? 'anon'}` });
  app.use((c, next) => (/\/(import|export\.csv)$/.test(c.url.pathname) ? heavy(c, next) : next()));
  app.get('/healthz', () => { db.prepare('SELECT 1').get(); return json({ status: 'ok' }); });
  auth.register(app, '/api/auth');

  app.post('/api/users', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(v.object({ email: v.string({ email: true, max: 254 }), password: v.string({ min: 12, max: 128, trim: false }), role: v.enum(['admin', 'staff'] as const).default('staff') }), await readJson(c.req));
    const created = users.createWithRole(b.email.normalize('NFKC').trim().toLowerCase(), await hashPassword(b.password), b.role);
    if (created === 'email_taken') throw new HttpError(409, 'このメールアドレスは既に使われています', 'email_taken');
    return json({ id: created.id, email: created.email, role: created.role }, { status: 201 });
  });

  // ================= 事業所・単位数マスタ =================
  app.get('/api/office', () => json(db.prepare('SELECT office_no AS officeNo, name, unit_price_milli AS unitPriceMilli, copay_percent AS copayPercent, version FROM office WHERE id = 1').get() ?? null));
  app.put('/api/office', async (c) => {
    needAdmin(c);
    const b = parseOrThrow(v.object({ officeNo: v.string({ pattern: /^\d{10}$/ }), name: v.string({ max: 100 }), unitPriceMilli: v.number({ int: true, min: 1000, max: 20000 }), copayPercent: v.number({ int: true, min: 0, max: 10 }).default(0) }), await readJson(c.req));
    withActor(db, actorOf(c), () => db.prepare(`INSERT INTO office (id, office_no, name, unit_price_milli, copay_percent) VALUES (1, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET office_no = excluded.office_no, name = excluded.name, unit_price_milli = excluded.unit_price_milli, copay_percent = excluded.copay_percent, version = version + 1`).run(b.officeNo, b.name, b.unitPriceMilli, b.copayPercent));
    return json({ ok: true });
  });
  app.get('/api/service-codes', () => json({ items: db.prepare('SELECT code, name, units, kind, valid_from AS validFrom, valid_to AS validTo FROM service_codes ORDER BY code, valid_from').all() }));
  app.post('/api/service-codes/import', async (c) => {
    needAdmin(c);
    const rows = readTable(new Uint8Array(await c.req.arrayBuffer()));
    const errors: { row: number; message: string }[] = [];
    const items = rows.map((r, i) => {
      const code = ascii(pick(r, ['サービスコード', 'code'])).toUpperCase(), name = str(pick(r, ['名称', 'サービス名', 'name']));
      const units = Number(ascii(pick(r, ['単位数', 'units']))), kind = str(pick(r, ['区分', 'kind'])) === '加算' || str(pick(r, ['区分', 'kind'])) === 'addition' ? 'addition' : 'base';
      const from = dateCell(pick(r, ['適用開始日', 'valid_from'])), to = dateCell(pick(r, ['適用終了日', 'valid_to']));
      if (!/^[0-9A-Z]{6}$/.test(code)) errors.push({ row: i + 2, message: 'サービスコードは英数字6桁にしてください' });
      else if (!name) errors.push({ row: i + 2, message: '名称が空です' });
      else if (!Number.isInteger(units) || units <= 0) errors.push({ row: i + 2, message: '単位数は1以上の整数にしてください' });
      else if (!from) errors.push({ row: i + 2, message: '適用開始日を読み取れません' });
      else if (to === undefined) errors.push({ row: i + 2, message: '適用終了日を読み取れません（空欄なら現行）' });
      return { code, name, units, kind, from: from ?? '', to: to ?? null };
    });
    if (errors.length) throw new HttpError(422, `${errors.length} 行にエラーがあります。1 行も登録していません`, 'invalid_rows', errors.slice(0, 50));
    withActor(db, actorOf(c), () => transaction(db, () => {
      const up = db.prepare(`INSERT INTO service_codes (code, name, units, kind, valid_from, valid_to) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(code) DO UPDATE SET name = excluded.name, units = excluded.units, kind = excluded.kind, valid_from = excluded.valid_from, valid_to = excluded.valid_to`);
      for (const it of items) up.run(it.code, it.name, it.units, it.kind, it.from, it.to);
    }));
    return json({ imported: items.length });
  });

  // ================= 利用者（個人情報は暗号化して保存） =================
  const insertRecipient = (d: { cert: string; name: string; kana: string; birth: string; municipality: string; from: string; to: string; limit: number }) => {
    const id = Number(db.prepare("INSERT INTO recipients (cert_idx, cert_enc, name_enc, kana_enc, kana_initial, birth_enc, municipality, decision_from, decision_to, copay_limit_yen) VALUES (?, '', '', '', ?, '', ?, ?, ?, ?)")
      .run(pii.certIdx(d.cert), [...d.kana][0] ?? '', d.municipality, d.from, d.to, d.limit).lastInsertRowid);
    // 暗号文の aad に行 ID を使うため、行を作ってから暗号化して書き込む（同じトランザクション内）
    db.prepare('UPDATE recipients SET cert_enc = ?, name_enc = ?, kana_enc = ?, birth_enc = ? WHERE id = ?').run(pii.enc('cert', id, d.cert), pii.enc('name', id, d.name), pii.enc('kana', id, d.kana), pii.enc('birth', id, d.birth), id);
    return id;
  };
  const view = (r: RecipientRow, full: boolean) => {
    const cert = pii.dec('cert', r.id, r.cert_enc);
    return { id: r.id, certNo: full ? cert : maskTail(cert, 4), name: pii.dec('name', r.id, r.name_enc), kana: pii.dec('kana', r.id, r.kana_enc), birthDate: full ? pii.dec('birth', r.id, r.birth_enc) : undefined, birthWareki: full ? toWareki(pii.dec('birth', r.id, r.birth_enc)).text : undefined, municipality: r.municipality, decisionFrom: r.decision_from, decisionTo: r.decision_to, copayLimitYen: r.copay_limit_yen, status: r.status, version: r.version };
  };
  const recipientBody = v.object({ certNo: v.string({ max: 20 }), name: v.string({ max: 100 }), kana: v.string({ max: 100 }), birthDate: isoDate, municipality: v.string({ pattern: /^\d{6}$/ }), decisionFrom: isoDate, decisionTo: isoDate, copayLimitYen: v.number({ int: true, min: 0, max: 1_000_000 }).default(0) });
  app.post('/api/recipients', async (c) => {
    const b = parseOrThrow(recipientBody, await readJson(c.req));
    const cert = normalizeCert(b.certNo);
    if (!/^\d{10}$/.test(cert)) throw new HttpError(422, '受給者証番号は10桁の数字で入力してください', 'validation_error', [{ path: 'certNo', message: '10桁の数字で入力してください' }]);
    if (b.decisionTo < b.decisionFrom) throw new HttpError(422, '支給決定期間の終了日が開始日より前です', 'validation_error');
    try {
      const id = withActor(db, actorOf(c), () => transaction(db, () => insertRecipient({ cert, name: b.name.trim(), kana: kanaNorm(b.kana), birth: b.birthDate, municipality: b.municipality, from: b.decisionFrom, to: b.decisionTo, limit: b.copayLimitYen })));
      return json({ id }, { status: 201 });
    } catch (e) { if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, 'この受給者証番号の利用者は既に登録されています', 'duplicate_recipient'); throw e; }
  });
  /** 一覧は受給者証番号をマスクして返す（全体は詳細の閲覧時だけ。閲覧は記録する）。検索: certNo=完全一致 / initial=フリガナの頭文字。 */
  app.get('/api/recipients', (c) => {
    const q = parseOrThrow(v.object({ certNo: v.string({ max: 20 }).optional(), initial: v.string({ max: 1 }).optional(), status: v.enum(['active', 'ended'] as const).optional(), limit: v.number({ int: true, min: 1, max: 200, coerce: true }).default(50), offset: v.number({ int: true, min: 0, coerce: true }).default(0) }), queryObject(c.url));
    const w = 'WHERE (:idx IS NULL OR cert_idx = :idx) AND (:ini IS NULL OR kana_initial = :ini) AND (:st IS NULL OR status = :st)';
    const args = { idx: q.certNo ? pii.certIdx(q.certNo) : null, ini: q.initial ? hiraganaToKatakana(q.initial) : null, st: q.status ?? null };
    if (q.certNo) log(c, 'search', null, 'certNo');
    const total = (db.prepare(`SELECT count(*) AS n FROM recipients ${w}`).get(args) as { n: number }).n;
    const rows = db.prepare(`SELECT * FROM recipients ${w} ORDER BY kana_initial, id LIMIT :limit OFFSET :offset`).all({ ...args, limit: q.limit, offset: q.offset }) as RecipientRow[];
    return json({ total, items: rows.map((r) => view(r, false)) });
  });
  app.get('/api/recipients/:id', (c) => {
    const r = db.prepare('SELECT * FROM recipients WHERE id = ?').get(Number(c.params.id)) as RecipientRow | undefined;
    if (!r) throw new HttpError(404, '利用者が見つかりません', 'not_found');
    log(c, 'view', r.id);
    return json(view(r, true));
  });
  app.patch('/api/recipients/:id', async (c) => {
    const b = parseOrThrow(v.object({ status: v.enum(['active', 'ended'] as const).optional(), decisionFrom: isoDate.optional(), decisionTo: isoDate.optional(), copayLimitYen: v.number({ int: true, min: 0, max: 1_000_000 }).optional(), municipality: v.string({ pattern: /^\d{6}$/ }).optional(), version: v.number({ int: true, min: 1 }) }), await readJson(c.req));
    const cur = db.prepare('SELECT * FROM recipients WHERE id = ?').get(Number(c.params.id)) as RecipientRow | undefined;
    if (!cur) throw new HttpError(404, '利用者が見つかりません', 'not_found');
    const next = { status: b.status ?? cur.status, from: b.decisionFrom ?? cur.decision_from, to: b.decisionTo ?? cur.decision_to, limit: b.copayLimitYen ?? cur.copay_limit_yen, muni: b.municipality ?? cur.municipality };
    if (next.to < next.from) throw new HttpError(422, '支給決定期間の終了日が開始日より前です', 'validation_error');
    const r = withActor(db, actorOf(c), () => db.prepare('UPDATE recipients SET status = ?, decision_from = ?, decision_to = ?, copay_limit_yen = ?, municipality = ?, version = version + 1 WHERE id = ? AND version = ?').run(next.status, next.from, next.to, next.limit, next.muni, cur.id, b.version));
    if (r.changes === 0) throw new HttpError(409, '他の職員が先に更新しました。最新の内容を取得してやり直してください', 'version_conflict');
    return json({ ok: true });
  });

  /**
   * Excel / CSV から利用者を一括登録・更新（受給者証番号で突き合わせ）。?dryRun=1 は検証だけ。エラーが1行でもあれば1行も登録しない。
   * 本文はファイルのバイト列そのもの（Content-Type は何でもよい。xlsx は先頭の PK で判定、それ以外は文字コードを自動判定）。
   */
  app.post('/api/recipients/import', async (c) => {
    const dry = queryObject(c.url).dryRun === '1';
    const rows = readTable(new Uint8Array(await c.req.arrayBuffer()));
    const errors: { row: number; message: string }[] = [], warnings: { row: number; message: string }[] = [];
    const seen = new Set<string>();
    const items: { cert: string; name: string; kana: string; birth: string; municipality: string; from: string; to: string; limit: number }[] = [];
    rows.forEach((r, i) => {
      const row = i + 2;
      const cert = certCell(pick(r, ['受給者証番号', '受給者証', 'cert_no', 'certNo']));
      const name = str(pick(r, ['氏名', '名前', 'name'])), kana = kanaNorm(str(pick(r, ['フリガナ', 'ふりがな', 'カナ', 'kana'])));
      const birth = dateCell(pick(r, ['生年月日', '誕生日', 'birth'])), muni = ascii(pick(r, ['市町村番号', '支給決定市町村番号', 'municipality']));
      const from = dateCell(pick(r, ['支給決定開始日', '支給開始日', 'decision_from'])), to = dateCell(pick(r, ['支給決定終了日', '支給終了日', 'decision_to']));
      const limit = Number(ascii(pick(r, ['負担上限月額', '上限額', 'copay_limit'])) || '0');
      const add = (m: string) => errors.push({ row, message: m });
      if (cert.padded) warnings.push({ row, message: `受給者証番号の先頭の0が欠けていたため補いました（${cert.value}）。Excel では文字列として入力してください` });
      if (!/^\d{10}$/.test(cert.value)) return add('受給者証番号は10桁の数字にしてください');
      if (seen.has(cert.value)) return add(`受給者証番号 ${maskTail(cert.value)} がファイル内で重複しています`);
      seen.add(cert.value);
      if (!name || [...name].length > 100) return add('氏名を100文字以内で入力してください');
      if (!/^[ァ-ヶー]+$/.test(kana)) return add('フリガナはカタカナ・ひらがなで入力してください');
      if (!birth) return add('生年月日を読み取れません（例: 2001-04-01 / 平成13年4月1日）');
      if (!/^\d{6}$/.test(muni)) return add('市町村番号は6桁の数字にしてください');
      if (!from || !to) return add('支給決定期間を読み取れません');
      if (to < from) return add('支給決定の終了日が開始日より前です');
      if (!Number.isInteger(limit) || limit < 0) return add('負担上限月額は0以上の整数にしてください');
      items.push({ cert: cert.value, name, kana, birth, municipality: muni, from, to, limit });
    });
    if (errors.length) throw new HttpError(422, `${errors.length} 行にエラーがあります。1 行も登録していません`, 'invalid_rows', errors.slice(0, 50));
    const exist = new Set((db.prepare('SELECT cert_idx FROM recipients').all() as { cert_idx: string }[]).map((r) => r.cert_idx));
    const update = items.filter((x) => exist.has(pii.certIdx(x.cert))).length;
    if (!dry) {
      withActor(db, actorOf(c), () => transaction(db, () => {
        for (const x of items) {
          const row = db.prepare('SELECT id FROM recipients WHERE cert_idx = ?').get(pii.certIdx(x.cert)) as { id: number } | undefined;
          if (!row) { insertRecipient(x); continue; }
          db.prepare("UPDATE recipients SET name_enc = ?, kana_enc = ?, kana_initial = ?, birth_enc = ?, municipality = ?, decision_from = ?, decision_to = ?, copay_limit_yen = ?, status = 'active', version = version + 1 WHERE id = ?")
            .run(pii.enc('name', row.id, x.name), pii.enc('kana', row.id, x.kana), [...x.kana][0] ?? '', pii.enc('birth', row.id, x.birth), x.municipality, x.from, x.to, x.limit, row.id);
        }
      }));
      log(c, 'import', null, `recipients:${items.length}`);
    }
    return json({ dryRun: dry, create: items.length - update, update, warnings: warnings.slice(0, 50) });
  });

  // ================= サービス提供の実績 =================
  const certToId = (cert: string) => (db.prepare('SELECT id FROM recipients WHERE cert_idx = ?').get(pii.certIdx(cert)) as { id: number } | undefined)?.id;
  app.post('/api/records', async (c) => {
    const b = parseOrThrow(v.object({ recipientId: v.number({ int: true, min: 1 }), serviceDate: isoDate, code: v.string({ pattern: /^[0-9A-Za-z]{6}$/ }), note: v.string({ max: 200, min: 0 }).default('') }), await readJson(c.req));
    try {
      const r = withActor(db, actorOf(c), () => db.prepare('INSERT INTO service_records (recipient_id, service_date, code, note, created_by) VALUES (?, ?, ?, ?, ?)').run(b.recipientId, b.serviceDate, b.code.toUpperCase(), b.note, uid(c)));
      return json({ id: Number(r.lastInsertRowid) }, { status: 201 });
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new HttpError(409, '同じ日の同じサービスが既に登録されています', 'duplicate_record');
      if (/FOREIGN KEY/.test((e as Error).message)) throw new HttpError(422, '利用者またはサービスコードが存在しません', 'validation_error');
      throw e;
    }
  });
  app.get('/api/records', (c) => {
    const q = parseOrThrow(v.object({ month, recipientId: v.number({ int: true, min: 1, coerce: true }).optional() }), queryObject(c.url));
    const { from, to } = monthBounds(q.month);
    return json({ items: db.prepare('SELECT id, recipient_id AS recipientId, service_date AS serviceDate, code, note FROM service_records WHERE voided_at IS NULL AND service_date >= ? AND service_date <= ? AND (? IS NULL OR recipient_id = ?) ORDER BY service_date, id LIMIT 5000').all(from, to, q.recipientId ?? null, q.recipientId ?? null) });
  });
  app.delete('/api/records/:id', (c) => {
    const month0 = (db.prepare('SELECT substr(service_date, 1, 7) AS m FROM service_records WHERE id = ? AND voided_at IS NULL').get(Number(c.params.id)) as { m: string } | undefined)?.m;
    if (!month0) throw new HttpError(404, '実績が見つかりません', 'not_found');
    if (db.prepare("SELECT 1 FROM billing_runs WHERE month = ? AND status = 'confirmed'").get(month0)) throw new HttpError(409, '請求確定済みの月の実績は取り消せません。先に請求を確定解除してください', 'month_confirmed');
    db.prepare('UPDATE service_records SET voided_at = ? WHERE id = ?').run(now().toISOString(), Number(c.params.id));
    return new Response(null, { status: 204 });
  });
  app.post('/api/records/import', async (c) => {
    const dry = queryObject(c.url).dryRun === '1';
    const rows = readTable(new Uint8Array(await c.req.arrayBuffer()));
    const errors: { row: number; message: string }[] = [], warnings: { row: number; message: string }[] = [];
    const items: { rid: number; date: string; code: string; note: string }[] = [];
    const seen = new Set<string>();
    const codes = new Set((db.prepare('SELECT code FROM service_codes').all() as { code: string }[]).map((x) => x.code));
    rows.forEach((r, i) => {
      const row = i + 2, cert = certCell(pick(r, ['受給者証番号', '受給者証', 'cert_no']));
      const date = dateCell(pick(r, ['提供日', 'サービス提供日', 'date'])), code = ascii(pick(r, ['サービスコード', 'code'])).toUpperCase(), note = str(pick(r, ['備考', 'note']));
      if (cert.padded) warnings.push({ row, message: `受給者証番号の先頭の0を補いました（${cert.value}）` });
      const rid = /^\d{10}$/.test(cert.value) ? certToId(cert.value) : undefined;
      if (!rid) return void errors.push({ row, message: '受給者証番号に該当する利用者がいません' });
      if (!date) return void errors.push({ row, message: '提供日を読み取れません' });
      if (!codes.has(code)) return void errors.push({ row, message: `サービスコード ${code || '(空)'} がマスタにありません` });
      const key = `${rid}|${date}|${code}`;
      if (seen.has(key)) return void errors.push({ row, message: '同じ利用者・日付・サービスの行が重複しています' });
      seen.add(key);
      items.push({ rid, date, code, note });
    });
    if (errors.length) throw new HttpError(422, `${errors.length} 行にエラーがあります。1 行も登録していません`, 'invalid_rows', errors.slice(0, 50));
    const has = db.prepare('SELECT 1 FROM service_records WHERE recipient_id = ? AND service_date = ? AND code = ?');
    const fresh = items.filter((x) => !has.get(x.rid, x.date, x.code)); // 取り込み済みの行は読み飛ばす（同じファイルを2回取り込んでも二重にならない）
    if (!dry) {
      withActor(db, actorOf(c), () => transaction(db, () => {
        const ins = db.prepare('INSERT OR IGNORE INTO service_records (recipient_id, service_date, code, note, created_by) VALUES (?, ?, ?, ?, ?)');
        for (const x of fresh) ins.run(x.rid, x.date, x.code, x.note, uid(c));
      }));
      log(c, 'import', null, `records:${fresh.length}`);
    }
    return json({ dryRun: dry, rows: items.length, create: fresh.length, skippedExisting: items.length - fresh.length, warnings: warnings.slice(0, 50) });
  });

  // ================= 月次請求 =================
  const runOf = (m: string) => db.prepare('SELECT * FROM billing_runs WHERE month = ?').get(m) as { id: number; month: string; status: 'draft' | 'confirmed'; unit_price_milli: number; copay_percent: number; total_yen: number; claim_yen: number; error_count: number; warning_count: number; created_by: number; confirmed_by: number | null; version: number } | undefined;
  const loadInputs = (m: string) => {
    const { from, to } = monthBounds(m);
    const recipients = new Map<number, RecipientInfo>();
    for (const r of db.prepare('SELECT * FROM recipients').all() as RecipientRow[]) recipients.set(r.id, { id: r.id, certNo: pii.dec('cert', r.id, r.cert_enc), municipality: r.municipality, decisionFrom: r.decision_from, decisionTo: r.decision_to, copayLimitYen: r.copay_limit_yen, status: r.status });
    const records = (db.prepare('SELECT recipient_id AS recipientId, service_date AS date, code FROM service_records WHERE voided_at IS NULL AND service_date >= ? AND service_date <= ?').all(from, to) as { recipientId: number; date: string; code: string }[]);
    const master = new Map((db.prepare('SELECT * FROM service_codes').all() as Master[]).map((x) => [x.code, x]));
    return { recipients, records, master };
  };
  /** 請求の計算（下書き）。何度でもやり直せる。確定済みの月は変更できない。 */
  app.post('/api/billing/:month/run', (c) => {
    const m = parseOrThrow(month, c.params.month);
    const office = db.prepare('SELECT unit_price_milli AS p, copay_percent AS c FROM office WHERE id = 1').get() as { p: number; c: number } | undefined;
    if (!office) throw new HttpError(409, '先に事業所の設定（単価）を登録してください', 'office_missing');
    if (runOf(m)?.status === 'confirmed') throw new HttpError(409, 'この月は確定済みです', 'month_confirmed');
    const inp = loadInputs(m);
    const res = buildBilling({ month: m, ...inp, unitPriceMilli: office.p, copayPercent: office.c });
    withActor(db, actorOf(c), () => transaction(db, () => {
      db.prepare('DELETE FROM billing_runs WHERE month = ?').run(m); // 明細・指摘は ON DELETE CASCADE
      const id = Number(db.prepare('INSERT INTO billing_runs (month, unit_price_milli, copay_percent, total_yen, claim_yen, error_count, warning_count, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(m, office.p, office.c, res.summary.totalYen, res.summary.claimYen, res.summary.errors, res.summary.warnings, uid(c)).lastInsertRowid);
      const li = db.prepare('INSERT INTO billing_lines (run_id, recipient_id, service_date, code, units, amount_yen, copay_yen, claim_yen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const l of res.lines) li.run(id, l.recipientId, l.date, l.code, l.units, l.amountYen, l.copayYen, l.claimYen);
      const ii = db.prepare('INSERT INTO billing_issues (run_id, recipient_id, level, code, message) VALUES (?, ?, ?, ?, ?)');
      for (const x of res.issues) ii.run(id, x.recipientId, x.level, x.code, x.message);
    }));
    return json({ month: m, ...res.summary });
  });
  app.get('/api/billing/:month', (c) => {
    const m = parseOrThrow(month, c.params.month);
    const run = runOf(m);
    if (!run) throw new HttpError(404, 'この月の請求はまだ計算されていません', 'not_found');
    const issues = (db.prepare('SELECT recipient_id AS recipientId, level, code, message FROM billing_issues WHERE run_id = ? ORDER BY level, recipient_id').all(run.id) as { recipientId: number | null; level: string; code: string; message: string }[]);
    const per = db.prepare('SELECT recipient_id AS recipientId, sum(units) AS units, sum(amount_yen) AS amountYen, sum(copay_yen) AS copayYen, sum(claim_yen) AS claimYen, count(*) AS lines FROM billing_lines WHERE run_id = ? GROUP BY recipient_id ORDER BY recipient_id').all(run.id) as { recipientId: number }[];
    const names = new Map((db.prepare('SELECT id, name_enc FROM recipients').all() as { id: number; name_enc: string }[]).map((r) => [r.id, pii.dec('name', r.id, r.name_enc)]));
    log(c, 'view', null, `billing:${m}`);
    return json({ month: m, status: run.status, totalYen: run.total_yen, claimYen: run.claim_yen, errors: run.error_count, warnings: run.warning_count, createdBy: run.created_by, confirmedBy: run.confirmed_by, version: run.version,
      recipients: per.map((p) => ({ ...p, name: names.get(p.recipientId) ?? '' })), issues: issues.map((x) => ({ ...x, name: x.recipientId ? (names.get(x.recipientId) ?? '') : '' })) });
  });
  /** 確定: 計算した本人とは別の職員が、エラー 0 件のときだけ。確定後は金額が変わらない（DB の制約でも保証）。 */
  app.post('/api/billing/:month/confirm', (c) => {
    const m = parseOrThrow(month, c.params.month);
    const run = runOf(m);
    if (!run) throw new HttpError(404, 'この月の請求はまだ計算されていません', 'not_found');
    if (run.status === 'confirmed') throw new HttpError(409, '確定済みです', 'month_confirmed');
    if (run.error_count > 0) throw new HttpError(409, `エラーが ${run.error_count} 件あります。解消して再計算してください`, 'has_errors');
    if (run.created_by === uid(c)) throw new HttpError(403, '計算した本人は確定できません。別の職員が内容を確認して確定してください', 'self_confirm');
    const r = withActor(db, actorOf(c), () => db.prepare("UPDATE billing_runs SET status = 'confirmed', confirmed_by = ?, confirmed_at = ?, version = version + 1 WHERE id = ? AND status = 'draft' AND version = ?").run(uid(c), now().toISOString(), run.id, run.version));
    if (r.changes === 0) throw new HttpError(409, '他の職員が先に更新しました', 'version_conflict');
    return json({ month: m, status: 'confirmed' });
  });
  app.post('/api/billing/:month/reopen', async (c) => {
    needAdmin(c);
    const m = parseOrThrow(month, c.params.month);
    const { reason } = parseOrThrow(v.object({ reason: v.string({ max: 200 }) }), await readJson(c.req));
    // 確定の取り消しは管理者だけ。理由を監査ログ（actor）に残す。下書きに戻すと、実績の修正と再計算ができる
    const r = withActor(db, `${actorOf(c)} reopen:${reason}`, () => db.prepare("UPDATE billing_runs SET status = 'draft', confirmed_by = NULL, confirmed_at = NULL, version = version + 1 WHERE month = ? AND status = 'confirmed'").run(m));
    if (r.changes === 0) throw new HttpError(409, '確定済みの請求がありません', 'not_confirmed');
    return json({ month: m, status: 'draft' });
  });
  /** 請求データの出力。確定済みの月だけ。既定は Shift_JIS（BOM なし）。出力は記録される。 */
  app.get('/api/billing/:month/export.csv', (c) => {
    const m = parseOrThrow(month, c.params.month);
    const enc = parseOrThrow(v.enum(['sjis', 'utf8'] as const).default('sjis'), queryObject(c.url).encoding);
    const run = runOf(m);
    if (run?.status !== 'confirmed') throw new HttpError(409, '確定した月だけ出力できます', 'not_confirmed');
    const office = db.prepare('SELECT office_no FROM office WHERE id = 1').get() as { office_no: string };
    const rows: unknown[][] = [['事業所番号', '請求年月', '市町村番号', '受給者証番号', 'フリガナ', 'サービスコード', '提供日', '単位数', '費用額', '利用者負担額', '請求額']];
    const recs = new Map((db.prepare('SELECT * FROM recipients').all() as RecipientRow[]).map((r) => [r.id, r]));
    for (const l of db.prepare('SELECT * FROM billing_lines WHERE run_id = ? ORDER BY recipient_id, service_date, code').all(run.id) as { recipient_id: number; service_date: string; code: string; units: number; amount_yen: number; copay_yen: number; claim_yen: number }[]) {
      const r = recs.get(l.recipient_id)!;
      rows.push([office.office_no, m.replace('-', ''), r.municipality, pii.dec('cert', r.id, r.cert_enc), pii.dec('kana', r.id, r.kana_enc), l.code, l.service_date.replaceAll('-', ''), l.units, l.amount_yen, l.copay_yen, l.claim_yen]);
    }
    log(c, 'export', null, `billing:${m}`);
    const text = stringifyCsv(rows, { bom: enc === 'utf8' });
    const body = enc === 'sjis' ? encodeShiftJis(text, { onUnmappable: 'replace' }) : text;
    return new Response(body as BodyInit, { headers: { 'content-type': `text/csv; charset=${enc === 'sjis' ? 'shift_jis' : 'utf-8'}`, 'content-disposition': `attachment; filename="billing-${m}.csv"`, 'cache-control': 'no-store' } });
  });

  app.get('/api/access-log', (c) => { needAdmin(c); return json({ items: db.prepare('SELECT a.id, u.email, a.action, a.recipient_id AS recipientId, a.detail, a.at FROM access_log a JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 200').all() }); });
  app.get('/api/audit-log', (c) => { needAdmin(c); return json({ items: db.prepare('SELECT id, table_name AS tableName, row_id AS rowId, action, actor, changed_at AS changedAt FROM audit_log ORDER BY id DESC LIMIT 200').all() }); });
  return { app, users };
}
