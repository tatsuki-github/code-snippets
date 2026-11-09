import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { toJstDate } from './lib/jpHolidays';
import { allocate, compareLocation, minRemainingDaysFor, type Line, type Lot } from './lib/stockAllocation';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class WmsError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'WmsError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'received' | 'allocated' | 'shipped' | 'cancelled';
const flow = defineMachine<Status, 'allocate' | 'deallocate' | 'ship' | 'cancel', undefined>({
  initial: 'received',
  final: ['shipped', 'cancelled'],
  transitions: [
    { from: 'received', event: 'allocate', to: 'allocated' },
    { from: 'allocated', event: 'deallocate', to: 'received' },
    { from: 'allocated', event: 'ship', to: 'shipped' },
    { from: ['received', 'allocated'], event: 'cancel', to: 'cancelled' },
  ],
});

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const order = (id: string) => { const r = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as Row | undefined; if (!r) throw new WmsError('not_found', '出荷指示が見つかりません'); return r; };
  const move = (r: Row, e: Parameters<typeof flow.next>[1]) => {
    let next: Status;
    try { next = flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new WmsError('conflict', `「${r.status}」の出荷指示では、この操作はできません`); throw err; }
    if (db.prepare('UPDATE orders SET status = ? WHERE id = ? AND status = ?').run(next, r.id, r.status).changes === 0) throw new WmsError('conflict', '他の操作と競合しました');
  };
  const lines = (id: string) => db.prepare('SELECT * FROM order_lines WHERE order_id = ? ORDER BY line_no').all(id) as Row[];

  /** 入荷。同じ商品・ロット・ロケーションなら数を足す。賞味期限管理の商品は賞味期限が必須。 */
  const receive = (a: Actor, i: { sku: string; lotNo: string; location: string; qty: number; expiresOn?: string }) => write(a, () => {
    const item = db.prepare('SELECT * FROM items WHERE sku = ?').get(i.sku) as Row | undefined;
    if (!item) throw new WmsError('invalid', '商品が登録されていません');
    if (item.shelf_life_days && !i.expiresOn) throw new WmsError('invalid', 'この商品は賞味期限が必要です');
    const hit = db.prepare('SELECT * FROM lots WHERE sku = ? AND lot_no = ? AND location = ?').get(i.sku, i.lotNo, i.location) as Row | undefined;
    if (hit) {
      if ((hit.expires_on ?? null) !== (i.expiresOn ?? null)) throw new WmsError('conflict', '同じロット番号で賞味期限が違います');
      db.prepare('UPDATE lots SET on_hand = on_hand + ? WHERE id = ?').run(i.qty, hit.id);
      return { lotId: hit.id };
    }
    const id = randomUUID();
    db.prepare('INSERT INTO lots (id, sku, lot_no, location, received_on, expires_on, on_hand) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, i.sku, i.lotNo, i.location, today(), i.expiresOn ?? null, i.qty);
    return { lotId: id };
  });
  const createOrder = (a: Actor, i: { customerId: number; shipOn: string; lines: { sku: string; qty: number }[] }) => write(a, () => {
    if (!db.prepare('SELECT 1 FROM customers WHERE id = ?').get(i.customerId)) throw new WmsError('invalid', '出荷先が見つかりません');
    for (const l of i.lines) if (!db.prepare('SELECT 1 FROM items WHERE sku = ?').get(l.sku)) throw new WmsError('invalid', `商品が登録されていません: ${l.sku}`);
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'SO', period: 'month', width: 5 }, now());
    db.prepare("INSERT INTO orders (id, number, customer_id, ship_on, status, created_at) VALUES (?, ?, ?, ?, 'received', ?)").run(id, number, i.customerId, i.shipOn, iso());
    i.lines.forEach((l, n) => db.prepare('INSERT INTO order_lines (order_id, line_no, sku, qty) VALUES (?, ?, ?, ?)').run(id, n + 1, l.sku, l.qty));
    return { id, number };
  });

  /**
   * 引当。出荷日を基準に、期限切れ・納品期限(1/3 ルールの出荷先)・前回より古い賞味期限のロットを除き、賞味期限の早い順に引き当てる。
   * 1 行でも足りなければ何も引き当てず 409(不足と除外理由を返す)。在庫の読み取りから記録までを 1 つのトランザクション(BEGIN IMMEDIATE)で行う。
   */
  const allocateOrder = (a: Actor, id: string) => write(a, () => {
    const o = order(id);
    const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(o.customer_id) as Row;
    const ls = lines(id);
    const skus = [...new Set(ls.map((l) => l.sku))];
    const lots: Lot[] = (db.prepare(`SELECT * FROM lots WHERE sku IN (${skus.map(() => '?').join(',')}) AND on_hand > allocated`).all(...skus) as Row[])
      .map((l) => ({ lotId: l.id, sku: l.sku, qty: l.on_hand - l.allocated, location: l.location, receivedOn: l.received_on, expiresOn: l.expires_on }));
    const req: Line[] = ls.map((l) => {
      const item = db.prepare('SELECT shelf_life_days FROM items WHERE sku = ?').get(l.sku) as Row;
      const last = db.prepare('SELECT expires_on FROM customer_last_expiry WHERE customer_id = ? AND sku = ?').get(o.customer_id, l.sku) as Row | undefined;
      return { lineId: String(l.line_no), sku: l.sku, qty: l.qty, minRemainingDays: cust.three_rule && item.shelf_life_days ? minRemainingDaysFor(item.shelf_life_days) : undefined, notOlderThan: last?.expires_on ?? null };
    });
    // 出荷日の時点で判定する(前日に引き当てても、出荷日に期限切れ・納品期限切れになるロットは出さない)
    const r = allocate(lots, req, { strategy: 'FEFO', today: o.ship_on > today() ? o.ship_on : today(), avoidSplit: true });
    if (r.shortages.length) throw new WmsError('conflict', '在庫が足りません', { shortages: r.shortages });
    move(o, 'allocate');
    for (const x of r.allocations) {
      db.prepare('INSERT INTO allocations (order_id, line_no, lot_id, qty) VALUES (?, ?, ?, ?)').run(id, Number(x.lineId), x.lotId, x.qty);
      // 条件つき更新: 引当可能数を超えるなら 0 件になり、トランザクションごと取り消す
      if (db.prepare('UPDATE lots SET allocated = allocated + ? WHERE id = ? AND on_hand - allocated >= ?').run(x.qty, x.lotId, x.qty).changes === 0) throw new WmsError('conflict', '他の引当と競合しました');
    }
    return { status: 'allocated', allocations: r.allocations };
  });
  const release = (id: string) => {
    for (const x of db.prepare('SELECT * FROM allocations WHERE order_id = ?').all(id) as Row[]) db.prepare('UPDATE lots SET allocated = allocated - ? WHERE id = ?').run(x.qty, x.lot_id);
    db.prepare('DELETE FROM allocations WHERE order_id = ?').run(id);
  };
  const deallocate = (a: Actor, id: string) => write(a, () => { const o = order(id); move(o, 'deallocate'); release(id); return { status: 'received' }; });
  const cancel = (a: Actor, id: string) => write(a, () => { const o = order(id); move(o, 'cancel'); release(id); return { status: 'cancelled' }; });
  /** ピッキングリスト。ロケーションの自然順(A-2 → A-10)に並べ、同じロケーション・ロットはまとめる。 */
  const pickingList = (_a: Actor, id: string) => {
    const o = order(id);
    if (o.status !== 'allocated') throw new WmsError('conflict', '引当済みの出荷指示ではありません');
    const rows = (db.prepare('SELECT l.location, l.sku, i.name, l.lot_no, l.expires_on, SUM(x.qty) AS qty FROM allocations x JOIN lots l ON l.id = x.lot_id JOIN items i ON i.sku = l.sku WHERE x.order_id = ? GROUP BY l.id').all(id) as Row[])
      .sort((p, q) => compareLocation(p.location, q.location));
    return stringifyCsv([['ロケーション', '商品コード', '商品名', 'ロット', '賞味期限', '数量'], ...rows.map((r) => [r.location, r.sku, r.name, r.lot_no, r.expires_on ?? '', r.qty])], { bom: true });
  };
  /** 出荷確定。在庫と引当を減らし、出荷先ごとに出した賞味期限の最大を記録する(次回の日付逆転防止)。 */
  const ship = (a: Actor, id: string) => write(a, () => {
    const o = order(id);
    move(o, 'ship');
    const xs = db.prepare('SELECT x.*, l.sku, l.expires_on FROM allocations x JOIN lots l ON l.id = x.lot_id WHERE x.order_id = ?').all(id) as Row[];
    for (const x of xs) {
      db.prepare('UPDATE lots SET on_hand = on_hand - ?, allocated = allocated - ? WHERE id = ?').run(x.qty, x.qty, x.lot_id);
      if (x.expires_on) db.prepare('INSERT INTO customer_last_expiry (customer_id, sku, expires_on) VALUES (?, ?, ?) ON CONFLICT (customer_id, sku) DO UPDATE SET expires_on = MAX(expires_on, excluded.expires_on)').run(o.customer_id, x.sku, x.expires_on);
    }
    return { status: 'shipped', shippedQty: xs.reduce((n, x) => n + x.qty, 0) };
  });
  /** 在庫(商品ごと)。期限切れは引当できない数として分ける。 */
  const stock = (_a: Actor, sku: string) => {
    const rows = db.prepare('SELECT * FROM lots WHERE sku = ? AND on_hand > 0 ORDER BY expires_on, received_on').all(sku) as Row[];
    const d = today();
    return {
      sku,
      onHand: rows.reduce((n, r) => n + r.on_hand, 0),
      allocated: rows.reduce((n, r) => n + r.allocated, 0),
      expired: rows.filter((r) => r.expires_on && r.expires_on < d).reduce((n, r) => n + r.on_hand - r.allocated, 0),
      available: rows.filter((r) => !r.expires_on || r.expires_on >= d).reduce((n, r) => n + r.on_hand - r.allocated, 0),
      lots: rows.map((r) => ({ lotNo: r.lot_no, location: r.location, expiresOn: r.expires_on, onHand: r.on_hand, allocated: r.allocated })),
    };
  };
  return { receive, createOrder, allocateOrder, deallocate, cancel, pickingList, ship, stock };
}
