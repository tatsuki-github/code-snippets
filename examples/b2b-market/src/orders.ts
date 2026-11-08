import type { DatabaseSync } from 'node:sqlite';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { summarizeInvoice, type TaxRate } from './lib/jpTax';
import { issueNumber } from './lib/documentNumber';
import { transaction, withActor } from './lib/sqliteDb';
import type { Org } from './repos';

export class MarketError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict' | 'credit_exceeded' | 'out_of_stock', message: string, public readonly details?: unknown) {
    super(message);
    this.name = 'MarketError';
  }
}
export type Side = 'brand' | 'retailer';
export type Status = 'placed' | 'accepted' | 'shipped' | 'delivered' | 'rejected' | 'cancelled';
export type Event = 'accept' | 'reject' | 'ship' | 'deliver' | 'cancel';
const only = (side: Side, label: string) => (c: { side: Side }) => (c.side === side ? true : `${label}はできません`);

/** 受注の状態遷移。誰が(ブランド/小売店)何をできるかを遷移表のガードで表す。 */
export const orderFlow = defineMachine<Status, Event, { side: Side }>({
  initial: 'placed',
  final: ['delivered', 'rejected', 'cancelled'],
  transitions: [
    { from: 'placed', event: 'accept', to: 'accepted', guard: only('brand', '小売店が受注を承諾すること') },
    { from: 'placed', event: 'reject', to: 'rejected', guard: only('brand', '小売店が受注を断ること') },
    { from: 'placed', event: 'cancel', to: 'cancelled', guard: only('retailer', 'ブランドが注文を取り消すこと') },
    { from: 'accepted', event: 'ship', to: 'shipped', guard: only('brand', '小売店が出荷登録すること') },
    { from: 'accepted', event: 'reject', to: 'rejected', guard: only('brand', '小売店が受注を断ること') },
    { from: 'shipped', event: 'deliver', to: 'delivered', guard: only('retailer', 'ブランドが納品確認すること') },
  ],
});
/** 与信枠を使っている状態(まだ請求・入金で消えていない注文)。 */
const OPEN: Status[] = ['placed', 'accepted', 'shipped', 'delivered'];

export type Actor = { userId: number; org: Org; isOperator: boolean };
export type PlaceInput = { brandId: string; lines: { productId: string; qty: number }[] };

export function createOrders(db: DatabaseSync, now: () => Date = () => new Date()) {
  const iso = () => now().toISOString();

  /** 小売店の与信の使用額 = 未請求の有効な注文の合計 + 未入金の請求残高。 */
  function exposure(retailerId: string): number {
    const open = db.prepare(`SELECT COALESCE(SUM(total), 0) AS s FROM orders WHERE retailer_id = ? AND invoice_id IS NULL AND status IN (${OPEN.map(() => '?').join(',')})`).get(retailerId, ...OPEN) as { s: number };
    const unpaid = db.prepare("SELECT COALESCE(SUM(total - paid), 0) AS s FROM invoices WHERE retailer_id = ? AND status <> 'paid'").get(retailerId) as { s: number };
    return open.s + unpaid.s;
  }
  const credit = (retailer: Org) => { const used = exposure(retailer.id); return { limit: retailer.creditLimit, used, available: Math.max(0, retailer.creditLimit - used) }; };

  /** 注文。在庫の引当・与信の確認・採番・登録を 1 つのトランザクションで行う(どれかが失敗したら全て戻る)。 */
  function place(a: Actor, input: PlaceInput) {
    if (a.org.kind !== 'retailer') throw new MarketError('forbidden', '注文できるのは小売店だけです');
    if (a.org.status !== 'active') throw new MarketError('forbidden', 'この取引先は現在注文できません');
    const ids = input.lines.map((l) => l.productId);
    if (input.lines.length === 0 || input.lines.length > 100) throw new MarketError('invalid', '明細は 1〜100 行で指定してください');
    if (new Set(ids).size !== ids.length) throw new MarketError('invalid', '同じ商品が複数行にあります。数量をまとめてください');
    return withActor(db, `user:${a.userId}`, () => transaction(db, () => {
      const brand = db.prepare("SELECT id, status FROM organizations WHERE id = ? AND kind = 'brand'").get(input.brandId) as { id: string; status: string } | undefined;
      if (!brand || brand.status !== 'active') throw new MarketError('not_found', 'ブランドが見つかりません');
      const lines = input.lines.map((l) => {
        const p = db.prepare('SELECT * FROM products WHERE id = ? AND brand_id = ? AND active = 1').get(l.productId, brand.id) as { id: string; sku: string; name: string; price: number; tax_rate: TaxRate; min_lot: number } | undefined;
        if (!p) throw new MarketError('not_found', `商品が見つかりません: ${l.productId.slice(0, 40)}`);
        if (!Number.isInteger(l.qty) || l.qty < p.min_lot || l.qty > 100_000) throw new MarketError('invalid', `${p.name}: 数量は ${p.min_lot} 以上の整数で指定してください`);
        // 在庫の引当は「足りるときだけ減らす」1 文で行う(読んでから書くと、同時注文で在庫がマイナスになる)
        if (db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?').run(l.qty, p.id, l.qty).changes === 0) throw new MarketError('out_of_stock', `${p.name}: 在庫が足りません`);
        return { ...p, qty: l.qty, amount: p.price * l.qty };
      });
      const sum = summarizeInvoice(lines.map((l) => ({ amount: l.amount, rate: l.tax_rate })));
      const c = credit(a.org);
      if (sum.total > c.available) throw new MarketError('credit_exceeded', `与信枠を超えています(利用可能額 ${c.available} 円 / 今回 ${sum.total} 円)`, c);
      const id = crypto.randomUUID();
      const { number } = issueNumber(db, { prefix: 'ORD', period: 'month' }, now());
      db.prepare('INSERT INTO orders (id, number, retailer_id, brand_id, status, subtotal, tax, total, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, number, a.org.id, brand.id, 'placed', sum.subtotal, sum.tax, sum.total, a.userId, iso());
      for (const l of lines) db.prepare('INSERT INTO order_lines (order_id, product_id, sku, name, unit_price, tax_rate, qty, amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, l.id, l.sku, l.name, l.price, l.tax_rate, l.qty, l.amount);
      return { id, number, status: 'placed' as Status, subtotal: sum.subtotal, tax: sum.tax, total: sum.total, byRate: sum.byRate };
    }));
  }

  type OrderRow = { id: string; number: string; retailer_id: string; brand_id: string; status: Status; subtotal: number; tax: number; total: number; tracking_no: string | null; created_at: string; delivered_at: string | null; invoice_id: string | null; version: number };
  /** 自分の組織(または運営)に関係する注文だけを返す。関係ない注文は「無い」扱い(404)。 */
  function load(a: Actor, id: string): OrderRow {
    const r = db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as OrderRow | undefined;
    if (!r || (!a.isOperator && r.retailer_id !== a.org.id && r.brand_id !== a.org.id)) throw new MarketError('not_found', '注文が見つかりません');
    return r;
  }
  const sideOf = (a: Actor, o: OrderRow): Side | null => (o.brand_id === a.org.id ? 'brand' : o.retailer_id === a.org.id ? 'retailer' : null);

  function transition(a: Actor, id: string, event: Event, input: { trackingNo?: string } = {}) {
    const o = load(a, id);
    const side = sideOf(a, o);
    if (!side) throw new MarketError('forbidden', '運営はこの操作を行えません');
    let to: Status;
    try {
      to = orderFlow.next(o.status, event, { side });
    } catch (e) {
      if (e instanceof TransitionError) throw new MarketError(e.code === 'guard_failed' ? 'forbidden' : 'conflict', e.message);
      throw e;
    }
    if (event === 'ship' && !input.trackingNo) throw new MarketError('invalid', '出荷には追跡番号が必要です');
    return withActor(db, `user:${a.userId}`, () => transaction(db, () => {
      // 「いまの状態が読んだときのままのときだけ」更新する(同時に別の人が操作していたら 409)
      const r = db.prepare(`UPDATE orders SET status = ?, version = version + 1, tracking_no = COALESCE(?, tracking_no), delivered_at = CASE WHEN ? = 'delivered' THEN ? ELSE delivered_at END WHERE id = ? AND status = ?`)
        .run(to, input.trackingNo ?? null, to, iso(), id, o.status);
      if (r.changes === 0) throw new MarketError('conflict', '他の操作が先に行われました。画面を更新してください');
      if (to === 'rejected' || to === 'cancelled') restock(id); // 断る・取り消しは引き当てた在庫を戻す
      return { id, status: to };
    }));
  }
  function restock(orderId: string) {
    for (const l of db.prepare('SELECT product_id, qty FROM order_lines WHERE order_id = ?').all(orderId) as { product_id: string; qty: number }[]) db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(l.qty, l.product_id);
  }

  function view(a: Actor, id: string) {
    const o = load(a, id);
    const lines = db.prepare('SELECT sku, name, unit_price AS unitPrice, tax_rate AS taxRate, qty, amount FROM order_lines WHERE order_id = ? ORDER BY sku').all(id);
    const side = sideOf(a, o);
    return { id: o.id, number: o.number, status: o.status, subtotal: o.subtotal, tax: o.tax, total: o.total, trackingNo: o.tracking_no, createdAt: o.created_at, deliveredAt: o.delivered_at, invoiceId: o.invoice_id, version: o.version, lines, allowed: side ? orderFlow.allowedEvents(o.status, { side }) : [] };
  }
  function list(a: Actor, status?: string) {
    const where = a.isOperator ? '1 = 1' : a.org.kind === 'brand' ? 'brand_id = ?' : 'retailer_id = ?';
    const args = a.isOperator ? [] : [a.org.id];
    const rows = db.prepare(`SELECT id, number, status, total, created_at AS createdAt, retailer_id AS retailerId, brand_id AS brandId FROM orders WHERE ${where}${status ? ' AND status = ?' : ''} ORDER BY created_at DESC, number DESC LIMIT 200`).all(...args, ...(status ? [status] : []));
    return rows;
  }
  return { place, transition, view, list, credit, exposure };
}
export type Orders = ReturnType<typeof createOrders>;
