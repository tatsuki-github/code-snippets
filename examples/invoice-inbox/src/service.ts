import type { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { ConcurrencyError, eventStore, type StoredEvent } from './lib/eventStore';
import { transaction } from './lib/sqliteDb';
import { sniffMedia } from './lib/visionExtract';
import { TransitionError } from './lib/stateMachine';
import { apply, approvalsRequired, complete, flow, initial, inspect, vendorKey, type Cmd, type Fields, type Invoice } from './domain';

export class InvoiceError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'duplicate_file' | 'duplicate_invoice' | 'extraction_failed', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'InvoiceError';
  }
}
export type Actor = { userId: number; role: 'admin' | 'accounting' | 'approver' | 'clerk' };
/** 画像・PDF から項目を取り出す処理(本番は visionExtract + Claude、テストは偽物)。 */
export type Extractor = (file: { bytes: Uint8Array; mime: string; name: string }) => Promise<Fields>;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function createService(db: DatabaseSync, o: { extract: Extractor; now?: () => Date }) {
  const now = o.now ?? (() => new Date());
  const store = eventStore(db, { now, snapshotEvery: 50 });
  const uuidFrom = (text: string) => { const h = createHash('sha256').update(text).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
  const today = () => new Date(now().getTime() + 9 * 3600_000).toISOString().slice(0, 10); // 日付は JST

  const streamOf = (id: string) => `invoice-${id}`;
  const load = (id: string): { inv: Invoice; version: number } => {
    const r = store.load(streamOf(id), apply, initial(id));
    if (!r.state.exists) throw new InvoiceError('not_found', '請求書が見つかりません');
    return { inv: r.state, version: r.version };
  };
  /**
   * 参照用の表(プロジェクション)。イベントを 1 件読むたびに、その請求書の「最新の状態」を表へ書き写す(UPSERT)。
   * 同じイベントを二度処理しても、途中から作り直しても、結果は同じになる。
   */
  const projectInvoice = (e: StoredEvent) => {
    const id = e.streamId.replace(/^invoice-/, '');
    const { state, version } = store.load(e.streamId, apply, initial(id));
    const f = state.fields;
    db.prepare(`INSERT INTO invoice_list (id, status, file_name, vendor_name, vendor_key, invoice_no, issue_date, due_date, total, required_approvals, approvals, warnings, pay_on, paid_on, received_at, updated_at, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET status = excluded.status, vendor_name = excluded.vendor_name, vendor_key = excluded.vendor_key, invoice_no = excluded.invoice_no, issue_date = excluded.issue_date, due_date = excluded.due_date, total = excluded.total,
        required_approvals = excluded.required_approvals, approvals = excluded.approvals, warnings = excluded.warnings, pay_on = excluded.pay_on, paid_on = excluded.paid_on, updated_at = excluded.updated_at, version = excluded.version`)
      .run(id, state.status, state.fileName, f.vendorName, f.vendorName ? vendorKey(f.vendorName) : null, f.invoiceNo, f.issueDate, f.dueDate, f.total, state.requiredApprovals, state.approvals.length, JSON.stringify(state.warnings), state.payOn, state.paidOn, state.receivedAt, state.updatedAt, version);
  };
  /** イベントの追記の直後に呼び、参照用の表を最新にする。 */
  const refresh = () => void store.project('invoice_list', projectInvoice);
  /** 表を空にして最初から作り直す(プロジェクションのバグを直した後など)。 */
  const rebuild = () => store.project('invoice_list', projectInvoice, { reset: () => void db.exec('DELETE FROM invoice_list') });

  /** 状態の遷移表で操作できるか確認する(できなければ 409 + 理由)。 */
  const allow = (inv: Invoice, cmd: Cmd) => {
    try { flow.next(inv.status, cmd); } catch (e) { if (e instanceof TransitionError) throw new InvoiceError('conflict', `この請求書は現在「${inv.status}」のため、この操作はできません`); throw e; }
  };
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new InvoiceError('forbidden', 'この操作を行う権限がありません'); };
  const append = (id: string, version: number, type: string, data: unknown, a: Actor, key?: string) => {
    try { return store.append(streamOf(id), version, [{ type, data, meta: { by: a.userId } }], { idempotencyKey: key }); } catch (e) {
      if (e instanceof ConcurrencyError) throw new InvoiceError('conflict', '他の操作が先に行われました。最新の状態を確認してください'); // 同時に操作した 2 人目はここで止まる
      throw e;
    }
  };

  // ---- コマンド
  function receive(a: Actor, file: { bytes: Uint8Array; name: string }, key?: string) {
    need(a, 'clerk');
    const mime = sniffMedia(file.bytes);
    if (!mime) throw new InvoiceError('invalid', 'PDF・JPEG・PNG・GIF・WebP のファイルを選んでください'); // 拡張子でなく中身で判定する
    if (file.bytes.length > MAX_FILE_BYTES) throw new InvoiceError('invalid', 'ファイルは 10MB までです');
    const name = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, '_').slice(0, 100) || 'invoice';
    const sha = createHash('sha256').update(file.bytes).digest('hex');
    // Idempotency-Key があれば、利用者とキーから請求書の ID を決める。同じリクエストの再送は同じ ID になり、2 件目を作らない
    const id = key ? uuidFrom(`${a.userId}:${key}`) : crypto.randomUUID();
    if (key && store.version(streamOf(id)) > 0) return { id, version: store.version(streamOf(id)), replayed: true };
    const r = transaction(db, () => {
      const dup = db.prepare('SELECT f.id FROM files f WHERE f.sha256 = ?').get(sha) as { id: string } | undefined;
      if (dup) throw new InvoiceError('duplicate_file', '同じファイルが既に取り込まれています', { fileId: dup.id });
      const fileId = crypto.randomUUID();
      db.prepare('INSERT INTO files (id, sha256, mime, size, name, data) VALUES (?, ?, ?, ?, ?, ?)').run(fileId, sha, mime, file.bytes.length, name, file.bytes);
      return append(id, 0, 'InvoiceReceived', { fileId, fileName: name, sha256: sha }, a, key);
    });
    refresh();
    return { id, version: r.version, replayed: false };
  }
  /** AI で項目を取り出す。取り出しは時間がかかるので、読んだ版を覚えておき、結果を追記するときに他の操作と衝突していないか確認する。 */
  async function extract(a: Actor, id: string) {
    need(a, 'clerk');
    const { inv, version } = load(id);
    allow(inv, 'extract');
    const file = db.prepare('SELECT data, mime, name FROM files WHERE id = ?').get(inv.fileId) as { data: Uint8Array; mime: string; name: string };
    let fields: Fields;
    try {
      fields = await o.extract({ bytes: new Uint8Array(file.data), mime: file.mime, name: file.name });
    } catch (e) {
      append(id, version, 'ExtractionFailed', { reason: (e as Error).message.slice(0, 200) }, a);
      refresh();
      throw new InvoiceError('extraction_failed', '読み取りに失敗しました。手入力で補ってください');
    }
    append(id, version, 'ExtractionCompleted', { fields, warnings: inspect(fields) }, a);
    refresh();
    return get(id); // 内部の集約(承認者のユーザー ID など)ではなく、公開用の形で返す
  }
  function correct(a: Actor, id: string, expectedVersion: number, changes: Partial<Fields>) {
    need(a, 'clerk');
    const { inv, version } = load(id);
    if (version !== expectedVersion) throw new InvoiceError('conflict', '他の操作が先に行われました。最新の状態を確認してください');
    allow(inv, 'correct');
    const fields: Fields = { ...inv.fields, ...changes };
    append(id, version, 'FieldsCorrected', { fields, warnings: inspect(fields), changed: Object.keys(changes) }, a);
    refresh();
    return get(id); // 内部の集約(承認者のユーザー ID など)ではなく、公開用の形で返す
  }
  function submit(a: Actor, id: string) {
    need(a, 'clerk');
    const r = transaction(db, () => {
      const { inv, version } = load(id);
      allow(inv, 'submit');
      const missing = complete(inv.fields);
      if (missing.length) throw new InvoiceError('invalid', `必須項目が未入力です: ${missing.join(', ')}`, { missing });
      // 同じ取引先の同じ請求書番号は 1 件だけ。別の集約をまたぐルールなので、追記と同じトランザクションで番号を予約する
      const key = vendorKey(inv.fields.vendorName!);
      const taken = db.prepare('SELECT invoice_id FROM invoice_numbers WHERE vendor_key = ? AND invoice_no = ?').get(key, inv.fields.invoiceNo) as { invoice_id: string } | undefined;
      if (taken && taken.invoice_id !== id) throw new InvoiceError('duplicate_invoice', '同じ取引先・同じ請求書番号の請求書が既にあります', { invoiceId: taken.invoice_id });
      db.prepare('INSERT OR REPLACE INTO invoice_numbers (vendor_key, invoice_no, invoice_id) VALUES (?, ?, ?)').run(key, inv.fields.invoiceNo, id);
      return append(id, version, 'SubmittedForApproval', { by: a.userId, required: approvalsRequired(inv.fields.total!) }, a);
    });
    refresh();
    return { version: r.version };
  }
  function approve(a: Actor, id: string) {
    need(a, 'approver');
    const { inv, version } = load(id);
    allow(inv, 'approve');
    if (inv.submittedBy === a.userId) throw new InvoiceError('forbidden', '自分が申請した請求書は承認できません'); // 職務分掌
    if (inv.approvals.includes(a.userId)) throw new InvoiceError('conflict', 'この請求書は既に承認しています');
    append(id, version, 'Approved', { by: a.userId }, a);
    refresh();
    return get(id); // 内部の集約(承認者のユーザー ID など)ではなく、公開用の形で返す
  }
  function reject(a: Actor, id: string, reason: string) {
    need(a, 'approver');
    const { inv, version } = load(id);
    allow(inv, 'reject');
    if (inv.submittedBy === a.userId) throw new InvoiceError('forbidden', '自分が申請した請求書は差し戻せません');
    if (!reason.trim() || reason.length > 500) throw new InvoiceError('invalid', '差し戻しの理由を 1〜500 文字で入力してください');
    append(id, version, 'Rejected', { by: a.userId, reason: reason.trim() }, a);
    refresh();
    return get(id); // 内部の集約(承認者のユーザー ID など)ではなく、公開用の形で返す
  }
  function schedule(a: Actor, id: string, payOn: string) {
    need(a, 'accounting');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payOn) || Number.isNaN(Date.parse(payOn))) throw new InvoiceError('invalid', '支払予定日は YYYY-MM-DD で指定してください');
    const { inv, version } = load(id);
    allow(inv, 'schedule');
    if (payOn < today()) throw new InvoiceError('invalid', '支払予定日は今日以降にしてください');
    append(id, version, 'PaymentScheduled', { payOn, by: a.userId }, a);
    refresh();
    return get(id); // 内部の集約(承認者のユーザー ID など)ではなく、公開用の形で返す
  }
  function pay(a: Actor, id: string) {
    need(a, 'accounting');
    const { inv, version } = load(id);
    if (inv.status === 'paid') return get(id); // 支払い済みの再実行(通信の再送)は、同じ結果を返すだけで二重に記録しない
    allow(inv, 'pay');
    append(id, version, 'PaymentCompleted', { paidOn: today(), by: a.userId }, a);
    refresh();
    return get(id); // 内部の集約(承認者のユーザー ID など)ではなく、公開用の形で返す
  }
  function voidInvoice(a: Actor, id: string, reason: string) {
    need(a);
    const r = transaction(db, () => {
      const { inv, version } = load(id);
      allow(inv, 'void');
      if (!reason.trim() || reason.length > 500) throw new InvoiceError('invalid', '取り消しの理由を 1〜500 文字で入力してください');
      const out = append(id, version, 'Voided', { by: a.userId, reason: reason.trim() }, a);
      db.prepare('DELETE FROM invoice_numbers WHERE invoice_id = ?').run(id); // 取り消した請求書の番号は再び使える(取引先が正しい請求書を再発行する)
      return out;
    });
    refresh();
    return { version: r.version };
  }

  // ---- 参照
  function view(inv: Invoice, version: number) { return viewOf(inv, version); }
  const viewOf = (inv: Invoice, version: number) => ({ id: inv.id, status: inv.status, fileName: inv.fileName, fields: inv.fields, warnings: inv.warnings, requiredApprovals: inv.requiredApprovals, approvals: inv.approvals.length, rejectedReason: inv.rejectedReason, payOn: inv.payOn, paidOn: inv.paidOn, version });
  function get(id: string) { const { inv, version } = load(id); return view(inv, version); }
  /** 監査証跡: 誰がいつ何をしたか(イベントそのもの)。 */
  const history = (id: string) => { load(id); return store.read(streamOf(id)).map((e) => ({ version: e.version, type: e.type, at: e.at, by: (e.meta as { by?: number }).by ?? null, data: e.type === 'ExtractionCompleted' ? { warnings: (e.data as { warnings: string[] }).warnings } : e.data })); };
  function list(q: { status?: string; vendor?: string; limit: number; offset: number }) {
    const where: string[] = [], args: (string | number)[] = [];
    if (q.status) { where.push('status = ?'); args.push(q.status); }
    if (q.vendor) { where.push('vendor_key = ?'); args.push(vendorKey(q.vendor)); }
    const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = (db.prepare(`SELECT COUNT(*) AS n FROM invoice_list ${w}`).get(...args) as { n: number }).n;
    const rows = db.prepare(`SELECT id, status, file_name AS fileName, vendor_name AS vendorName, invoice_no AS invoiceNo, issue_date AS issueDate, due_date AS dueDate, total, required_approvals AS requiredApprovals, approvals, warnings, pay_on AS payOn, paid_on AS paidOn, received_at AS receivedAt
      FROM invoice_list ${w} ORDER BY received_at DESC, id LIMIT ? OFFSET ?`).all(...args, q.limit, q.offset) as { warnings: string }[];
    return { total, invoices: rows.map((r) => ({ ...r, warnings: JSON.parse(r.warnings) })) };
  }
  /** 取引先ごとの月次の支払予定額(支払い待ち・支払い済み)。 */
  const payables = (month: string) => db.prepare(`SELECT vendor_name AS vendorName, COUNT(*) AS invoices, SUM(total) AS total FROM invoice_list WHERE status IN ('payment_scheduled', 'paid') AND substr(COALESCE(paid_on, pay_on), 1, 7) = ? GROUP BY vendor_key ORDER BY total DESC`).all(month);
  const file = (id: string) => {
    const { inv } = load(id);
    const f = db.prepare('SELECT data, mime, name FROM files WHERE id = ?').get(inv.fileId) as { data: Uint8Array; mime: string; name: string };
    return f;
  };
  return { receive, extract, correct, submit, approve, reject, schedule, pay, voidInvoice, get, history, list, payables, file, refresh, rebuild, store };
}
export type Service = ReturnType<typeof createService>;
