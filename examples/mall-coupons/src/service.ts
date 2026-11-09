import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { IDEMPOTENCY_SQL, sqliteIdempotency } from './lib/sqliteIdempotency';
import { bestCombination, evaluateCoupon, type Context, type Coupon, type Evaluation, type Item } from './lib/couponRules';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'member' };
type Row = Record<string, any>;
export type RuleIn = Omit<Coupon, 'id'>;
const startOfJstDay = (ms: number) => Math.floor((ms + 9 * 3600_000) / 86_400_000) * 86_400_000 - 9 * 3600_000;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  db.exec(IDEMPOTENCY_SQL);
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
  const rowCoupon = (r: Row): Coupon => ({ id: String(r.id), ...JSON.parse(r.rule_json) });
  const segments = (userId: number): string[] => JSON.parse(((db.prepare('SELECT segments_json FROM member_profiles WHERE user_id = ?').get(userId) as Row | undefined)?.segments_json ?? '[]'));
  const purchases = (userId: number) => (db.prepare('SELECT COUNT(*) AS n FROM orders WHERE user_id = ?').get(userId) as Row).n as number;
  const usage = (userId: number, couponId: number, t: number) => ({
    userTotal: (db.prepare('SELECT COUNT(*) AS n FROM redemptions WHERE user_id = ? AND coupon_id = ?').get(userId, couponId) as Row).n as number,
    userToday: (db.prepare('SELECT COUNT(*) AS n FROM redemptions WHERE user_id = ? AND coupon_id = ? AND at_ms >= ?').get(userId, couponId, startOfJstDay(t)) as Row).n as number,
    totalUsed: (db.prepare('SELECT COUNT(*) AS n FROM redemptions WHERE coupon_id = ?').get(couponId) as Row).n as number,
  });
  const claimed = (userId: number, couponId: number) => db.prepare('SELECT 1 FROM claims WHERE user_id = ? AND coupon_id = ?').get(userId, couponId) !== undefined;
  const ctxFor = (userId: number, couponId: number, store: string, items: Item[], t: number): Context => ({ now: t, store, items, user: { segments: segments(userId), purchases: purchases(userId) }, usage: usage(userId, couponId, t) });

  const setSegments = (a: Actor, userId: number, list: string[]) => write(a, () => { adminOnly(a); db.prepare('INSERT INTO member_profiles (user_id, segments_json) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET segments_json = excluded.segments_json').run(userId, JSON.stringify(list)); return { userId, segments: list }; });
  const addCoupon = (a: Actor, i: { code: string; title: string; rule: RuleIn; claimRequired?: boolean }) => write(a, () => {
    adminOnly(a);
    // 条件の書き方の誤り(割合が 100 超・時間帯の形式など)は、空のカートで試し評価して 422 にする
    range(() => evaluateCoupon({ id: 'check', ...i.rule }, { now: now().getTime(), store: '', items: [], user: { segments: [], purchases: 0 }, usage: { userTotal: 0, userToday: 0, totalUsed: 0 } }));
    try { return { id: Number(db.prepare('INSERT INTO coupons (code, title, rule_json, claim_required) VALUES (?, ?, ?, ?)').run(i.code, i.title, JSON.stringify(i.rule), i.claimRequired ? 1 : 0).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じコードのクーポンがあります'); throw e; }
  });
  /** 限定配布のクーポンを受け取る。会員区分・有効期間が合わなければ 409(理由つき)、二重の受け取りも 409 */
  const claim = (a: Actor, couponId: number) => write(a, () => {
    const r = db.prepare('SELECT * FROM coupons WHERE id = ? AND active = 1').get(couponId) as Row | undefined;
    if (!r) throw new AppError('not_found', 'クーポンが見つかりません');
    if (!r.claim_required) throw new AppError('conflict', 'このクーポンは受け取りが不要です');
    const c = rowCoupon(r); const t = now().getTime();
    const pre: Evaluation = evaluateCoupon({ ...c, minSpend: undefined, categories: undefined }, ctxFor(a.userId, couponId, c.stores?.[0] ?? '', [{ sku: '-', category: '-', price: 1, qty: 1 }], t));
    const bad = pre.reasons.filter((x) => ['segment_mismatch', 'expired', 'not_started', 'quota_exhausted'].includes(x));
    if (bad.length) throw new AppError('conflict', `受け取れません: ${bad.join(', ')}`, { reasons: bad });
    if (claimed(a.userId, couponId)) throw new AppError('conflict', 'すでに受け取っています');
    db.prepare('INSERT INTO claims (user_id, coupon_id, at_ms) VALUES (?, ?, ?)').run(a.userId, couponId, t);
    return { couponId, claimed: true };
  });
  /** その人が(受け取り済みなら)使える候補のクーポン */
  const candidates = (userId: number) => (db.prepare('SELECT * FROM coupons WHERE active = 1 ORDER BY id').all() as Row[]).filter((r) => !r.claim_required || claimed(userId, r.id));
  /** カートの試算: 候補ごとの判定(使えない理由つき)と、最適な組み合わせ。couponIds を渡すと、その組み合わせを検証する */
  const compute = (userId: number, store: string, items: Item[], couponIds?: number[]) => {
    const t = now().getTime(); const rows = candidates(userId);
    const evals: Record<string, Evaluation> = {};
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    for (const r of rows) evals[r.id] = range(() => evaluateCoupon(rowCoupon(r), ctxFor(userId, r.id, store, items, t)));
    let picked: number[], discount: number;
    if (couponIds === undefined) {
      const best = range(() => bestCombination(rows.map(rowCoupon), { ...ctxFor(userId, 0, store, items, t), usage: (id: string) => usage(userId, Number(id), t) })); // 回数・枚数の上限はクーポンごと
      picked = best.picked.map(Number); discount = best.discount;
    } else {
      for (const id of couponIds) { const e = evals[id]; if (!e) throw new AppError('invalid', `使えるクーポンではありません: ${id}`); if (!e.eligible) throw new AppError('conflict', `クーポン ${id} は使えません: ${e.reasons.join(', ')}`, { couponId: id, reasons: e.reasons }); }
      const chosen = rows.filter((r) => couponIds.includes(r.id)).map(rowCoupon);
      const groups = chosen.map((c) => c.exclusiveGroup).filter(Boolean);
      if ((chosen.length > 1 && chosen.some((c) => c.exclusive)) || new Set(groups).size !== groups.length) throw new AppError('invalid', '併用できない組み合わせです');
      picked = couponIds; discount = Math.min(subtotal, couponIds.reduce((s, id) => s + evals[id]!.discount, 0));
    }
    return { subtotal, discount, total: subtotal - discount, picked, evaluations: Object.fromEntries(rows.map((r) => [r.code, { ...evals[r.id]!, couponId: r.id }])) };
  };
  const preview = (a: Actor, i: { store: string; items: Item[]; couponIds?: number[] }) => compute(a.userId, i.store, i.items, i.couponIds);
  /** 会計。Idempotency-Key 必須(通信の再送で二重に使わない)。使うクーポンは会計の直前にもう一度確かめ、回数・枚数の上限は同じトランザクションで数える */
  const order = (a: Actor, i: { store: string; items: Item[]; couponIds?: number[] }, key: string) => {
    const r = idem.run(`user:${a.userId}`, key, JSON.stringify(i), () => write(a, () => {
      const c = compute(a.userId, i.store, i.items, i.couponIds); const t = now().getTime();
      const orderId = Number(db.prepare('INSERT INTO orders (user_id, store, subtotal, discount, total, at_ms) VALUES (?, ?, ?, ?, ?, ?)').run(a.userId, i.store, c.subtotal, c.discount, c.total, t).lastInsertRowid);
      for (const id of c.picked) db.prepare('INSERT INTO redemptions (order_id, user_id, coupon_id, discount, at_ms) VALUES (?, ?, ?, ?, ?)').run(orderId, a.userId, id, (Object.values(c.evaluations) as { couponId: number; discount: number }[]).find((e) => e.couponId === id)!.discount, t);
      return { orderId, subtotal: c.subtotal, discount: c.discount, total: c.total, coupons: c.picked };
    }));
    return { ...r.value, replayed: r.replayed };
  };
  return { setSegments, addCoupon, claim, preview, order };
}
