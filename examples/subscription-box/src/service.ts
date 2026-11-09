import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, isHoliday, toJstDate } from './lib/jpHolidays';
import { summarizeInvoice } from './lib/jpTax';
import { canChange, checkPlan, shipDate, tierDiscount, upcoming, type Plan, type Tier } from './lib/subscriptionCycle';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'support' };
type Row = Record<string, any>;
/** 変更の締切: 出荷の 3 出荷日前。回数割引: 1 回目から 10%、4 回目から 15% */
export const CUTOFF_DAYS = 3;
/** バッチが止まっていたときに遡って確定する日数(出荷日がこれより前の回は取りこぼしとして扱う) */
export const CATCHUP_DAYS = 45;
export const TIERS: Tier[] = [{ from: 1, pct: 10 }, { from: 4, pct: 15 }];
/** 出荷できない日: 日曜・祝日・年末年始(12/29〜1/3)。土曜は出荷する */
export const shippable = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0 && !isHoliday(d) && !/^(12-(29|30|31)|01-0[123])$/.test(d.slice(5));

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const sub = (id: number) => { const r = db.prepare('SELECT * FROM subscriptions WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '定期便が見つかりません'); return r; };
  const active = (id: number) => { const s = sub(id); if (s.status !== 'active') throw new AppError('conflict', '解約済みの定期便です'); return s; };
  const planOf = (s: Row): Plan => ({ anchor: s.anchor, every: s.every, unit: s.unit });
  const unique = <T>(fn: () => T, msg: string) => { try { return fn(); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', msg); throw e; } };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };

  const addProduct = (a: Actor, i: { name: string; priceExcl: number }) => write(a, () => { adminOnly(a); return unique(() => ({ id: Number(db.prepare('INSERT INTO products (name, price_excl) VALUES (?, ?)').run(i.name, i.priceExcl).lastInsertRowid) }), '同じ名前の商品があります'); });
  const addCustomer = (a: Actor, i: { name: string }) => write(a, () => ({ id: Number(db.prepare('INSERT INTO customers (name) VALUES (?)').run(i.name).lastInsertRowid) }));
  const setItems = (id: number, items: { productId: number; qty: number }[]) => {
    if (new Set(items.map((x) => x.productId)).size !== items.length) throw new AppError('invalid', '商品が重複しています');
    for (const it of items) { const p = db.prepare('SELECT active FROM products WHERE id = ?').get(it.productId) as Row | undefined; if (!p || !p.active) throw new AppError('invalid', `商品が見つかりません: ${it.productId}`); }
    db.prepare('DELETE FROM subscription_items WHERE subscription_id = ?').run(id);
    for (const it of items) db.prepare('INSERT INTO subscription_items (subscription_id, product_id, qty) VALUES (?, ?, ?)').run(id, it.productId, it.qty);
  };
  const subscribe = (a: Actor, i: { customerId: number; anchor: string; every: number; unit: 'week' | 'month'; items: { productId: number; qty: number }[] }) => write(a, () => {
    if (!db.prepare('SELECT 1 FROM customers WHERE id = ?').get(i.customerId)) throw new AppError('not_found', '顧客が見つかりません');
    range(() => checkPlan(i));
    if (i.anchor < today()) throw new AppError('invalid', '最初のお届け日は今日以降にしてください');
    const id = Number(db.prepare('INSERT INTO subscriptions (customer_id, anchor, every, unit, created_at) VALUES (?, ?, ?, ?, ?)').run(i.customerId, i.anchor, i.every, i.unit, now().toISOString()).lastInsertRowid);
    setItems(id, i.items);
    return { id };
  });

  /** これからの予定。各回に、出荷日・状態・変更の締切・確定済みの注文・見込みの回数割引を付ける */
  const schedule = (id: number, count = 6) => {
    const s = sub(id);
    const skipped = (db.prepare('SELECT nominal FROM skips WHERE subscription_id = ?').all(id) as Row[]).map((r) => r.nominal as string);
    const paused = (db.prepare('SELECT from_on AS "from", to_on AS "to" FROM pauses WHERE subscription_id = ?').all(id) as Row[]) as { from: string; to: string }[];
    const placed = (db.prepare("SELECT COUNT(*) AS n FROM orders WHERE subscription_id = ? AND status != 'cancelled'").get(id) as Row).n as number;
    const list = upcoming(planOf(s), today(), count, { isShippable: shippable, skipped, paused });
    let next = placed + 1;
    return list.map((u) => {
      const order = db.prepare('SELECT id, order_no AS orderNo, status FROM orders WHERE subscription_id = ? AND nominal = ?').get(id, u.nominal) as Row | undefined;
      const c = canChange(u.ship, today(), { cutoffDays: CUTOFF_DAYS, isShippable: shippable });
      const orderNo = order ? order.orderNo : u.status === 'scheduled' ? next++ : null;
      return { nominal: u.nominal, ship: u.ship, status: u.status, changeDeadline: c.deadline, changeable: c.ok && !order, order: order ? { id: order.id, status: order.status } : null, orderNo, discountPct: orderNo ? tierDiscount(orderNo, TIERS) : null };
    });
  };
  const get = (id: number) => {
    const s = sub(id);
    return { id, status: s.status, plan: planOf(s), items: db.prepare('SELECT p.id AS productId, p.name, i.qty FROM subscription_items i JOIN products p ON p.id = i.product_id WHERE i.subscription_id = ? ORDER BY p.id').all(id), upcoming: s.status === 'active' ? schedule(id) : [] };
  };

  /** スキップ。指定は名目の日。締切を過ぎた回・確定済みの回・予定にない日は不可 */
  const skip = (a: Actor, id: number, nominal: string) => write(a, () => {
    active(id);
    const e = schedule(id, 12).find((x) => x.nominal === nominal);
    if (!e) throw new AppError('invalid', '予定にない日です');
    if (e.status === 'skipped') throw new AppError('conflict', 'すでにスキップしています');
    if (!e.changeable) throw new AppError('conflict', `変更の締切(${e.changeDeadline})を過ぎています`);
    db.prepare('INSERT INTO skips (subscription_id, nominal) VALUES (?, ?)').run(id, nominal);
    return { nominal, skipped: true };
  });
  const unskip = (a: Actor, id: number, nominal: string) => write(a, () => {
    active(id);
    const e = schedule(id, 12).find((x) => x.nominal === nominal);
    if (!e || e.status !== 'skipped') throw new AppError('not_found', 'スキップしている回ではありません');
    if (!e.changeable) throw new AppError('conflict', `変更の締切(${e.changeDeadline})を過ぎています`);
    db.prepare('DELETE FROM skips WHERE subscription_id = ? AND nominal = ?').run(id, nominal);
    return { nominal, skipped: false };
  });
  /** 一時停止。期間内の名目の日は発送しない。確定済み・締切後の回が含まれる期間は不可 */
  const pause = (a: Actor, id: number, i: { from: string; to: string }) => write(a, () => {
    const s = active(id);
    if (i.to < i.from) throw new AppError('invalid', '期間が逆です');
    if (i.from < today()) throw new AppError('invalid', '過去の日からは停止できません');
    const hit = upcoming(planOf(s), i.from, 24, { isShippable: shippable }).filter((u) => u.nominal >= i.from && u.nominal <= i.to);
    for (const u of hit) if (!canChange(u.ship, today(), { cutoffDays: CUTOFF_DAYS, isShippable: shippable }).ok || db.prepare('SELECT 1 FROM orders WHERE subscription_id = ? AND nominal = ?').get(id, u.nominal)) throw new AppError('conflict', `${u.nominal} の分は変更の締切を過ぎているか、確定済みです`);
    return { id: Number(db.prepare('INSERT INTO pauses (subscription_id, from_on, to_on) VALUES (?, ?, ?)').run(id, i.from, i.to).lastInsertRowid) };
  });
  const resume = (a: Actor, id: number, pauseId: number) => write(a, () => {
    active(id);
    if (db.prepare('DELETE FROM pauses WHERE id = ? AND subscription_id = ?').run(pauseId, id).changes !== 1) throw new AppError('not_found', '停止が見つかりません');
    return { id: pauseId, resumed: true };
  });
  /** 内容の変更。次に確定する回の締切を過ぎていれば不可(バッチで確定するまで待つ) */
  const changeItems = (a: Actor, id: number, items: { productId: number; qty: number }[]) => write(a, () => {
    active(id);
    const next = schedule(id, 12).find((e) => e.status === 'scheduled' && !e.order);
    if (next && !next.changeable) throw new AppError('conflict', `次回(${next.ship})の変更の締切(${next.changeDeadline})を過ぎています。確定後に変更してください`);
    setItems(id, items);
    return { id };
  });
  const cancel = (a: Actor, id: number) => write(a, () => { active(id); db.prepare("UPDATE subscriptions SET status = 'cancelled' WHERE id = ?").run(id); return { id, status: 'cancelled' }; });

  /**
   * 注文の確定バッチ(管理者)。変更の締切を過ぎた回(止まっていたときのため CATCHUP_DAYS 日前の出荷日まで遡る)のうち、スキップ・停止でなく、まだ注文になっていない回を確定する。何度流しても同じ(契約 × 名目の日で重複しない)。
   * 金額: 商品の合計(税抜) − 回数割引(切り捨て) に 10% の消費税(切り捨て)
   */
  const confirmOrders = (a: Actor, date?: string) => write(a, () => {
    adminOnly(a);
    const on = date ?? today();
    const created: { subscriptionId: number; orderId: number; nominal: string; total: number }[] = [];
    for (const s of db.prepare("SELECT * FROM subscriptions WHERE status = 'active' ORDER BY id").all() as Row[]) {
      const skipped = new Set((db.prepare('SELECT nominal FROM skips WHERE subscription_id = ?').all(s.id) as Row[]).map((r) => r.nominal as string));
      const paused = (db.prepare('SELECT from_on AS "from", to_on AS "to" FROM pauses WHERE subscription_id = ?').all(s.id) as Row[]) as { from: string; to: string }[];
      const items = db.prepare('SELECT i.product_id, p.name, p.price_excl, i.qty FROM subscription_items i JOIN products p ON p.id = i.product_id WHERE i.subscription_id = ? ORDER BY i.product_id').all(s.id) as Row[];
      for (const u of upcoming(planOf(s), addDays(on, -CATCHUP_DAYS), 24, { isShippable: shippable, skipped: [...skipped], paused })) {
        if (canChange(u.ship, on, { cutoffDays: CUTOFF_DAYS, isShippable: shippable }).ok) break; // これ以降はまだ締切前
        if (u.status !== 'scheduled' || db.prepare('SELECT 1 FROM orders WHERE subscription_id = ? AND nominal = ?').get(s.id, u.nominal)) continue;
        const no = ((db.prepare("SELECT COUNT(*) AS n FROM orders WHERE subscription_id = ? AND status != 'cancelled'").get(s.id) as Row).n as number) + 1;
        const pct = tierDiscount(no, TIERS);
        const subtotal = items.reduce((t, x) => t + x.price_excl * x.qty, 0);
        const discount = Math.floor((subtotal * pct) / 100);
        const inv = summarizeInvoice([{ amount: subtotal - discount, rate: 10 }], { priceMode: 'exclusive' });
        const orderId = Number(db.prepare('INSERT INTO orders (subscription_id, nominal, ship_date, order_no, discount_pct, subtotal, discount, tax, total, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(s.id, u.nominal, u.ship, no, pct, subtotal, discount, inv.tax, inv.total, now().toISOString()).lastInsertRowid);
        for (const x of items) db.prepare('INSERT INTO order_lines (order_id, product_id, name, unit_price_excl, qty) VALUES (?, ?, ?, ?, ?)').run(orderId, x.product_id, x.name, x.price_excl, x.qty);
        created.push({ subscriptionId: s.id, orderId, nominal: u.nominal, total: inv.total });
      }
    }
    return { date: on, created };
  });
  const orders = (subscriptionId: number) => db.prepare('SELECT id, nominal, ship_date AS shipDate, order_no AS orderNo, discount_pct AS discountPct, subtotal, discount, tax, total, status FROM orders WHERE subscription_id = ? ORDER BY nominal').all(subscriptionId);
  /** 発送済み・取消。発送済みは取り消せない(返品は別の手続き) */
  const setOrderStatus = (a: Actor, orderId: number, status: 'shipped' | 'cancelled') => write(a, () => {
    const o2 = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Row | undefined;
    if (!o2) throw new AppError('not_found', '注文が見つかりません');
    if (o2.status !== 'pending') throw new AppError('conflict', `${o2.status} の注文は変更できません`);
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, orderId);
    return { id: orderId, status };
  });
  void shipDate;
  return { addProduct, addCustomer, subscribe, get, skip, unskip, pause, resume, changeItems, cancel, confirmOrders, orders, setOrderStatus };
}
