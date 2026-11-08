import type { DatabaseSync } from 'node:sqlite';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { buildWhere, facetCounts, parseSearch, type Spec } from './lib/facetSearch';
import { parseSort } from './lib/listQuery';
import { pageMeta, parsePageParams } from './lib/pagination';
import { normalizeForSearch } from './lib/kana';
import { prefectureCode, PREFECTURES } from './lib/geo';
import { checkImage, readImageInfo, stripImageMetadata } from './lib/imageMeta';
import { parsePhone } from './lib/jpPhone';
import { transaction, withActor } from './lib/sqliteDb';

export class PortalError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'rate_limited' | 'mileage_rollback', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'PortalError';
  }
}
export type Status = 'draft' | 'published' | 'sold' | 'hidden';
export type VEvent = 'publish' | 'unpublish' | 'sell' | 'hide' | 'unhide';
type Ctx = { role: 'admin' | 'dealer'; photos: number };
const by = (role: Ctx['role'], label: string) => (c: Ctx) => (c.role === role ? true : `${label}はできません`);
export const vehicleFlow = defineMachine<Status, VEvent, Ctx>({
  initial: 'draft',
  final: ['sold'],
  transitions: [
    { from: 'draft', event: 'publish', to: 'published', guard: (c) => (c.role !== 'dealer' ? '公開できるのは販売店だけです' : c.photos > 0 ? true : '公開には写真が 1 枚以上必要です') },
    { from: 'published', event: 'unpublish', to: 'draft', guard: by('dealer', '運営が掲載を取り下げること(非表示を使ってください)') },
    { from: 'published', event: 'sell', to: 'sold', guard: by('dealer', '運営が成約にすること') },
    { from: 'published', event: 'hide', to: 'hidden', guard: by('admin', '販売店が運営の非表示にすること') },
    { from: 'hidden', event: 'unhide', to: 'published', guard: by('admin', '販売店が非表示を解除すること') },
  ],
});

export const MAKERS: Record<string, string> = { toyota: 'トヨタ', honda: 'ホンダ', nissan: '日産', mazda: 'マツダ', subaru: 'スバル', suzuki: 'スズキ', daihatsu: 'ダイハツ', mitsubishi: '三菱' };
export const BODIES = ['sedan', 'compact', 'suv', 'minivan', 'kei', 'sports', 'wagon', 'truck'] as const;
export const LIMITS = { photos: 20, photoBytes: 5 * 1024 * 1024, favorites: 200, inquiriesPerHour: 3, mileageMax: 2_000_000 };

/** 検索画面の項目定義。列名はここにあるものだけが SQL に入る。 */
export const SEARCH_SPEC: Spec = {
  maker: { type: 'enum', column: 'maker' }, body: { type: 'enum', column: 'body' }, color: { type: 'enum', column: 'color' }, prefecture: { type: 'enum', column: 'prefecture' },
  price: { type: 'range', column: 'total_price', min: 0, max: 100_000_000, integer: true }, year: { type: 'range', column: 'year', min: 1960, max: 2100, integer: true }, mileage: { type: 'range', column: 'mileage_km', min: 0, max: LIMITS.mileageMax, integer: true },
  hybrid: { type: 'boolean', column: 'hybrid' }, q: { type: 'text', columns: ['search_key'], normalize: normalizeForSearch },
};
const SORTS: Record<string, string> = { price: 'total_price', year: 'year', mileage: 'mileage_km', published_at: 'published_at' };
const searchKey = (v: { makerName: string; maker: string; model: string; color: string }) => normalizeForSearch(`${v.makerName} ${v.maker} ${v.model} ${v.color}`);

export type Actor = { userId: number; role: 'admin' | 'dealer' | 'member'; dealerId: string | null };
export type VehicleInput = { chassisNo: string; maker: string; model: string; body: string; year: number; mileageKm: number; color: string; hybrid: boolean; prefecture: string; price: number; fees: number; description: string };
type VRow = { id: string; dealer_id: string; chassis_no: string; maker: string; maker_name: string; model: string; body: string; year: number; mileage_km: number; color: string; hybrid: number; prefecture: string; price: number; fees: number; total_price: number; previous_price: number | null; price_changed_at: string | null; description: string; status: Status; views: number; published_at: string | null; created_at: string; version: number };

export function createPortal(db: DatabaseSync, now: () => Date = () => new Date()) {
  const iso = () => now().toISOString();
  const dealer = (a: Actor): string => { if (a.role !== 'dealer' || !a.dealerId) throw new PortalError('forbidden', '販売店のスタッフだけが行える操作です'); return a.dealerId; };
  const photoCount = (id: string) => (db.prepare('SELECT COUNT(*) AS n FROM photos WHERE vehicle_id = ?').get(id) as { n: number }).n;

  /** 自分の販売店の車両。他店の車両・存在しない車両は同じ 404。 */
  function own(a: Actor, id: string): VRow {
    const v = db.prepare('SELECT * FROM vehicles WHERE id = ? AND dealer_id = ?').get(id, a.role === 'admin' ? (db.prepare('SELECT dealer_id FROM vehicles WHERE id = ?').get(id) as { dealer_id: string } | undefined)?.dealer_id ?? '' : dealer(a)) as VRow | undefined;
    if (!v) throw new PortalError('not_found', '車両が見つかりません');
    return v;
  }
  function validate(i: VehicleInput) {
    const chassis = i.chassisNo.normalize('NFKC').trim().toUpperCase();
    if (!/^[A-Z0-9]{2,12}-\d{4,8}$/.test(chassis)) throw new PortalError('invalid', '車台番号は「ZVW30-1234567」の形式で入力してください');
    if (!MAKERS[i.maker]) throw new PortalError('invalid', 'メーカーが正しくありません');
    if (!(BODIES as readonly string[]).includes(i.body)) throw new PortalError('invalid', 'ボディタイプが正しくありません');
    if (!Number.isInteger(i.year) || i.year < 1960 || i.year > now().getUTCFullYear() + 1) throw new PortalError('invalid', '年式が正しくありません');
    if (!Number.isInteger(i.mileageKm) || i.mileageKm < 0 || i.mileageKm > LIMITS.mileageMax) throw new PortalError('invalid', '走行距離が正しくありません');
    if (!Number.isInteger(i.price) || i.price < 1 || i.price > 100_000_000 || !Number.isInteger(i.fees) || i.fees < 0 || i.fees > 5_000_000) throw new PortalError('invalid', '価格または諸費用が正しくありません');
    const pref = PREFECTURES[(prefectureCode(i.prefecture) ?? 0) - 1];
    if (!pref) throw new PortalError('invalid', '都道府県が正しくありません');
    if (!i.model.trim() || i.model.length > 60 || !i.color.trim() || i.color.length > 20) throw new PortalError('invalid', '車種または色が正しくありません');
    // 制御文字は除く(表示や CSV 出力で崩れる原因になる)
    const description = i.description.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁠-⁤﻿]/g, '').trim();
    if (description.length > 2000) throw new PortalError('invalid', '説明は 2000 文字以内です');
    return { ...i, chassisNo: chassis, prefecture: pref, description, model: i.model.normalize('NFKC').trim(), color: i.color.trim() };
  }

  function create(a: Actor, input: VehicleInput) {
    const dealerId = dealer(a);
    const v = validate(input);
    const id = crypto.randomUUID();
    try {
      withActor(db, `user:${a.userId}`, () => db.prepare(`INSERT INTO vehicles (id, dealer_id, chassis_no, maker, maker_name, model, body, year, mileage_km, color, hybrid, prefecture, price, fees, total_price, description, search_key, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`)
        .run(id, dealerId, v.chassisNo, v.maker, MAKERS[v.maker]!, v.model, v.body, v.year, v.mileageKm, v.color, v.hybrid ? 1 : 0, v.prefecture, v.price, v.fees, v.price + v.fees, v.description, searchKey({ makerName: MAKERS[v.maker]!, maker: v.maker, model: v.model, color: v.color }), iso(), iso()));
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new PortalError('conflict', 'この車台番号は既に登録されています');
      throw e;
    }
    return { id, status: 'draft' as Status };
  }
  /** 更新(楽観ロック)。公開済みの車の走行距離は減らせない(メーター巻き戻しの防止)。価格を変えたら直前の価格と日付を残す(値下げ表示用)。 */
  function update(a: Actor, id: string, input: { version: number; price?: number; fees?: number; mileageKm?: number; description?: string; color?: string }) {
    const v = own(a, id);
    if (v.status === 'sold' || v.status === 'hidden') throw new PortalError('conflict', '成約済み・非表示の車両は編集できません');
    if (input.mileageKm !== undefined && input.mileageKm < v.mileage_km && v.status === 'published') throw new PortalError('mileage_rollback', '公開中の車両の走行距離は減らせません。誤りの場合は運営に連絡してください');
    const merged = validate({ chassisNo: v.chassis_no, maker: v.maker, model: v.model, body: v.body, year: v.year, mileageKm: input.mileageKm ?? v.mileage_km, color: input.color ?? v.color, hybrid: !!v.hybrid, prefecture: v.prefecture, price: input.price ?? v.price, fees: input.fees ?? v.fees, description: input.description ?? v.description });
    const priceChanged = merged.price + merged.fees !== v.total_price;
    const r = withActor(db, `user:${a.userId}`, () => db.prepare(`UPDATE vehicles SET mileage_km = ?, color = ?, price = ?, fees = ?, total_price = ?, description = ?, search_key = ?,
      previous_price = CASE WHEN ? THEN total_price ELSE previous_price END, price_changed_at = CASE WHEN ? THEN ? ELSE price_changed_at END, updated_at = ?, version = version + 1 WHERE id = ? AND version = ?`)
      .run(merged.mileageKm, merged.color, merged.price, merged.fees, merged.price + merged.fees, merged.description, searchKey({ makerName: v.maker_name, maker: v.maker, model: v.model, color: merged.color }), priceChanged ? 1 : 0, priceChanged ? 1 : 0, iso(), iso(), id, input.version));
    if (r.changes === 0) throw new PortalError('conflict', '他の画面で更新されています。最新の内容を取得し直してください');
    return { id, version: input.version + 1 };
  }
  function transition(a: Actor, id: string, event: VEvent) {
    if (a.role === 'member') throw new PortalError('forbidden', 'この操作は行えません');
    const v = own(a, id);
    let to: Status;
    try { to = vehicleFlow.next(v.status, event, { role: a.role, photos: photoCount(id) }); } catch (e) {
      if (e instanceof TransitionError) throw new PortalError(e.code === 'guard_failed' ? 'forbidden' : 'conflict', e.message);
      throw e;
    }
    const r = withActor(db, `user:${a.userId}`, () => db.prepare("UPDATE vehicles SET status = ?, published_at = CASE WHEN ? = 'published' AND published_at IS NULL THEN ? ELSE published_at END, updated_at = ?, version = version + 1 WHERE id = ? AND status = ?").run(to, to, iso(), iso(), id, v.status));
    if (r.changes === 0) throw new PortalError('conflict', '他の操作が先に行われました');
    return { id, status: to };
  }

  // ---- 写真(アップロードされたバイト列は拡張子や Content-Type を信用せず、中身で検査する)
  function addPhoto(a: Actor, id: string, bytes: Uint8Array) {
    const v = own(a, id);
    if (v.status === 'sold') throw new PortalError('conflict', '成約済みの車両には写真を追加できません');
    const problems = checkImage(bytes, { maxBytes: LIMITS.photoBytes, maxPixels: 40_000_000, formats: ['jpeg', 'png'] });
    if (problems.length) throw new PortalError('invalid', `写真を受け付けられません: ${problems.join(' / ')}`);
    const info = readImageInfo(bytes)!;
    const clean = stripImageMetadata(bytes, { keepOrientation: true }); // 撮影場所(GPS)・端末情報を公開しない。向きだけ残す
    return transaction(db, () => {
      const pos = (db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS p FROM photos WHERE vehicle_id = ?').get(id) as { p: number }).p;
      if (pos > LIMITS.photos) throw new PortalError('conflict', `写真は ${LIMITS.photos} 枚までです`);
      const pid = crypto.randomUUID();
      db.prepare('INSERT INTO photos (id, vehicle_id, position, mime, width, height, data) VALUES (?, ?, ?, ?, ?, ?, ?)').run(pid, id, pos, info.format === 'png' ? 'image/png' : 'image/jpeg', info.width, info.height, clean);
      return { id: pid, position: pos, width: info.width, height: info.height };
    });
  }
  function photo(a: Actor | null, id: string) {
    const p = db.prepare('SELECT p.mime, p.data, v.status, v.dealer_id FROM photos p JOIN vehicles v ON v.id = p.vehicle_id WHERE p.id = ?').get(id) as { mime: string; data: Uint8Array; status: Status; dealer_id: string } | undefined;
    const visible = p && (p.status === 'published' || p.status === 'sold' || (a && (a.role === 'admin' || (a.role === 'dealer' && a.dealerId === p.dealer_id))));
    if (!p || !visible) throw new PortalError('not_found', '画像が見つかりません');
    return p;
  }

  // ---- 検索
  function search(query: URLSearchParams) {
    const parsed = parseSearch(query, SEARCH_SPEC);
    if (parsed.errors.length) throw new PortalError('invalid', parsed.errors[0]!, parsed.errors);
    let sort;
    try { sort = parseSort(query.get('sort'), Object.keys(SORTS), [{ field: 'published_at', direction: 'desc' }]); } catch { throw new PortalError('invalid', 'sort が正しくありません(price / year / mileage / published_at、先頭に - で降順)'); }
    let page;
    try { page = parsePageParams({ page: query.get('page') ?? undefined, limit: query.get('limit') ?? undefined }, { defaultLimit: 20, maxLimit: 50 }); } catch { throw new PortalError('invalid', 'page / limit が正しくありません'); }
    const base = { sql: "status = 'published'", args: [] as (string | number)[] };
    const w = buildWhere(parsed.filters, SEARCH_SPEC, { base });
    const run = (sql: string, ...args: (string | number)[]) => db.prepare(sql).all(...args) as Record<string, unknown>[];
    const total = Number(run(`SELECT COUNT(*) AS n FROM vehicles WHERE ${w.sql}`, ...w.args)[0]!.n);
    const order = sort.map((s) => `${SORTS[s.field]} ${s.direction === 'desc' ? 'DESC' : 'ASC'}`).concat('id').join(', ');
    const dropSince = new Date(now().getTime() - 14 * 86_400_000).toISOString();
    // 結合せずサブクエリで取る(結合すると id / status / prefecture などの列名が販売店の表と衝突し、条件の列名を書き換える必要が出る)
    const rows = run(`SELECT id, maker_name AS makerName, model, body, year, mileage_km AS mileageKm, color, hybrid, prefecture, total_price AS totalPrice,
        (SELECT name FROM dealers WHERE dealers.id = vehicles.dealer_id) AS dealer,
        (previous_price IS NOT NULL AND total_price < previous_price AND price_changed_at >= ?) AS priceDropped, previous_price AS previousPrice,
        (SELECT id FROM photos WHERE photos.vehicle_id = vehicles.id ORDER BY position LIMIT 1) AS photoId
      FROM vehicles WHERE ${w.sql} ORDER BY ${order} LIMIT ? OFFSET ?`, dropSince, ...w.args, page.limit, page.offset);
    return {
      ...pageMeta(total, page),
      items: rows.map((r) => ({ ...r, hybrid: !!r.hybrid, priceDropped: !!r.priceDropped, previousPrice: r.priceDropped ? r.previousPrice : null, photoUrl: r.photoId ? `/photos/${r.photoId}` : null, photoId: undefined })),
      facets: facetCounts(run, 'vehicles', parsed.filters, SEARCH_SPEC, ['maker', 'body', 'color', 'prefecture', 'price'], { base }),
    };
  }
  function detail(a: Actor | null, id: string) {
    const v = db.prepare('SELECT v.*, d.name AS dealer_name, d.prefecture AS dealer_pref FROM vehicles v JOIN dealers d ON d.id = v.dealer_id WHERE v.id = ?').get(id) as (VRow & { dealer_name: string }) | undefined;
    const mine = v && a && (a.role === 'admin' || (a.role === 'dealer' && a.dealerId === v.dealer_id));
    if (!v || !(v.status === 'published' || v.status === 'sold' || mine)) throw new PortalError('not_found', '車両が見つかりません');
    if (!mine && v.status === 'published') db.prepare('UPDATE vehicles SET views = views + 1 WHERE id = ?').run(id);
    const photos = (db.prepare('SELECT id, position, width, height FROM photos WHERE vehicle_id = ? ORDER BY position').all(id) as { id: string }[]).map((p) => ({ ...p, url: `/photos/${p.id}` }));
    return { id: v.id, status: v.status, makerName: v.maker_name, model: v.model, body: v.body, year: v.year, mileageKm: v.mileage_km, color: v.color, hybrid: !!v.hybrid, prefecture: v.prefecture, price: v.price, fees: v.fees, totalPrice: v.total_price, description: v.description, dealer: v.dealer_name, photos, ...(mine ? { chassisNo: v.chassis_no, views: v.views, version: v.version } : {}) };
  }

  // ---- お気に入り・問い合わせ
  function favorite(a: Actor, id: string, on: boolean) {
    if (on) {
      const v = db.prepare("SELECT 1 FROM vehicles WHERE id = ? AND status IN ('published', 'sold')").get(id);
      if (!v) throw new PortalError('not_found', '車両が見つかりません');
      const n = (db.prepare('SELECT COUNT(*) AS n FROM favorites WHERE user_id = ?').get(a.userId) as { n: number }).n;
      if (n >= LIMITS.favorites && !db.prepare('SELECT 1 FROM favorites WHERE user_id = ? AND vehicle_id = ?').get(a.userId, id)) throw new PortalError('conflict', `お気に入りは ${LIMITS.favorites} 件までです`);
      db.prepare('INSERT OR IGNORE INTO favorites (user_id, vehicle_id, created_at) VALUES (?, ?, ?)').run(a.userId, id, iso());
    } else db.prepare('DELETE FROM favorites WHERE user_id = ? AND vehicle_id = ?').run(a.userId, id);
  }
  const favorites = (a: Actor) => (db.prepare(`SELECT v.id, v.maker_name AS makerName, v.model, v.total_price AS totalPrice, v.status FROM favorites f JOIN vehicles v ON v.id = f.vehicle_id WHERE f.user_id = ? AND v.status IN ('published', 'sold') ORDER BY f.created_at DESC`).all(a.userId));
  function inquire(a: Actor, id: string, input: { name: string; phone?: string; message: string }) {
    const v = db.prepare("SELECT dealer_id FROM vehicles WHERE id = ? AND status = 'published'").get(id) as { dealer_id: string } | undefined;
    if (!v) throw new PortalError('not_found', '車両が見つかりません');
    const message = input.message.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim();
    if (message.length < 10 || message.length > 1000 || !input.name.trim() || input.name.length > 50) throw new PortalError('invalid', 'お名前と、10〜1000 文字のお問い合わせ内容を入力してください');
    let phone: string | null = null;
    if (input.phone) { const p = parsePhone(input.phone); if (!p || p.kind === 'unknown') throw new PortalError('invalid', '電話番号の形式が正しくありません'); phone = p.digits; }
    return transaction(db, () => {
      const recent = (db.prepare('SELECT COUNT(*) AS n FROM inquiries WHERE user_id = ? AND created_at > ?').get(a.userId, new Date(now().getTime() - 3600_000).toISOString()) as { n: number }).n;
      if (recent >= LIMITS.inquiriesPerHour) throw new PortalError('rate_limited', 'お問い合わせの回数が上限に達しました。しばらくしてからお試しください');
      if (db.prepare("SELECT 1 FROM inquiries WHERE user_id = ? AND vehicle_id = ? AND status = 'unread'").get(a.userId, id)) throw new PortalError('conflict', 'この車両へのお問い合わせは送信済みです。販売店からの連絡をお待ちください');
      const iid = crypto.randomUUID();
      db.prepare('INSERT INTO inquiries (id, vehicle_id, dealer_id, user_id, name, phone, message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(iid, id, v.dealer_id, a.userId, input.name.trim(), phone, message, iso());
      return { id: iid };
    });
  }
  const inquiries = (a: Actor) => db.prepare('SELECT i.id, i.vehicle_id AS vehicleId, v.model, i.name, i.phone, i.message, i.status, i.created_at AS createdAt FROM inquiries i JOIN vehicles v ON v.id = i.vehicle_id WHERE i.dealer_id = ? ORDER BY i.created_at DESC LIMIT 200').all(dealer(a));
  function markRead(a: Actor, id: string) {
    if (db.prepare("UPDATE inquiries SET status = 'read' WHERE id = ? AND dealer_id = ?").run(id, dealer(a)).changes === 0) throw new PortalError('not_found', 'お問い合わせが見つかりません');
  }
  const myVehicles = (a: Actor) => db.prepare('SELECT id, model, status, total_price AS totalPrice, views, version, (SELECT COUNT(*) FROM photos WHERE vehicle_id = vehicles.id) AS photos FROM vehicles WHERE dealer_id = ? ORDER BY updated_at DESC LIMIT 500').all(dealer(a));
  return { create, update, transition, addPhoto, photo, search, detail, favorite, favorites, inquire, inquiries, markRead, myVehicles };
}
export type Portal = ReturnType<typeof createPortal>;
