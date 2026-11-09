import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addBusinessDays, addDays, isBusinessDay, toJstDate } from './lib/jpHolidays';
import { demandStats, replenish } from './lib/reorderPlan';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
const flow = defineMachine<Status, 'place' | 'receive_part' | 'receive_all' | 'cancel', undefined>({
  initial: 'draft', final: ['received', 'cancelled'],
  transitions: [
    { from: 'draft', event: 'place', to: 'ordered' },
    { from: ['ordered', 'partial'], event: 'receive_part', to: 'partial' },
    { from: ['ordered', 'partial'], event: 'receive_all', to: 'received' },
    { from: 'draft', event: 'cancel', to: 'cancelled' },
  ],
});
/** 需要の実績を見る日数。これに満たない商品は提案しない */
const WINDOW = 28;
const MIN_DAYS = 14;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const jstHour = () => new Date(now().getTime() + 9 * 3600_000).getUTCHours();
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const item = (sku: string) => { const r = db.prepare('SELECT * FROM items WHERE sku = ?').get(sku) as Row | undefined; if (!r) throw new AppError('not_found', '商品が見つかりません'); return r; };
  const po = (id: string) => { const r = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '発注が見つかりません'); return r; };
  const move = (r: Row, e: Parameters<typeof flow.next>[1]): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の発注では、この操作はできません`); throw err; }
  };
  const onOrder = (sku: string) => (db.prepare("SELECT COALESCE(SUM(l.qty - l.received), 0) AS n FROM po_lines l JOIN purchase_orders p ON p.id = l.po_id WHERE l.sku = ? AND p.status IN ('ordered', 'partial')").get(sku) as Row).n as number;

  const addSupplier = (a: Actor, i: { name: string; leadDays: number; cutoffHour?: number }) => write(a, () => {
    try { return { id: Number(db.prepare('INSERT INTO suppliers (name, lead_days, cutoff_hour) VALUES (?, ?, ?)').run(i.name, i.leadDays, i.cutoffHour ?? 14).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の仕入先があります'); throw e; }
  });
  const addItem = (a: Actor, i: { sku: string; name: string; supplierId: number; lot?: number; moq?: number; maxStock?: number; serviceLevel?: number; onHand?: number }) => write(a, () => {
    if (!db.prepare('SELECT 1 FROM suppliers WHERE id = ?').get(i.supplierId)) throw new AppError('invalid', '仕入先が見つかりません');
    try { db.prepare('INSERT INTO items (sku, name, supplier_id, lot, moq, max_stock, service_level, on_hand) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(i.sku, i.name, i.supplierId, i.lot ?? 1, i.moq ?? 0, i.maxStock ?? null, i.serviceLevel ?? 0.95, i.onHand ?? 0); }
    catch (e) { if (String((e as Error).message).includes('UNIQUE') || String((e as Error).message).includes('PRIMARY')) throw new AppError('conflict', '同じ商品コードがあります'); throw e; }
    return { sku: i.sku };
  });
  /** 日次の販売数。同じ日を送り直したら差分だけ手持ちを調整する(二重に引かない)。 */
  const sell = (a: Actor, sku: string, i: { date: string; qty: number }) => write(a, () => {
    const it = item(sku);
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    const prev = (db.prepare('SELECT qty FROM daily_sales WHERE sku = ? AND date = ?').get(sku, i.date) as Row | undefined)?.qty ?? 0;
    const onHand = it.on_hand + prev - i.qty;
    if (onHand < 0) throw new AppError('conflict', '手持ち在庫を超える販売です', { onHand: it.on_hand + prev });
    db.prepare('INSERT INTO daily_sales (sku, date, qty) VALUES (?, ?, ?) ON CONFLICT (sku, date) DO UPDATE SET qty = excluded.qty').run(sku, i.date, i.qty);
    db.prepare('UPDATE items SET on_hand = ? WHERE sku = ?').run(onHand, sku);
    return { sku, onHand };
  });
  /** 棚卸。手持ち在庫を実数で上書きする(監査ログに旧値が残る)。 */
  const count = (a: Actor, sku: string, onHand: number) => write(a, () => { item(sku); db.prepare('UPDATE items SET on_hand = ? WHERE sku = ?').run(onHand, sku); return { sku, onHand }; });
  const position = (sku: string) => { const it = item(sku); return { sku, onHand: it.on_hand, onOrder: onOrder(sku) }; };

  /** 補充の提案。基準日の前日までの直近 28 日の需要(売れなかった日は 0)で計算する。当日は途中なので数えない。実績が 14 日に満たない商品は提案しない。 */
  const proposals = (asOf = today()) => {
    const since = addDays(asOf, -WINDOW);
    const until = addDays(asOf, -1);
    return (db.prepare('SELECT * FROM items ORDER BY sku').all() as Row[]).map((it) => {
      const sales = new Map((db.prepare('SELECT date, qty FROM daily_sales WHERE sku = ? AND date >= ? AND date <= ?').all(it.sku, since, until) as Row[]).map((r) => [r.date as string, r.qty as number]));
      if (sales.size < MIN_DAYS) return { sku: it.sku, name: it.name, status: 'insufficient_history' as const, days: sales.size };
      const daily = Array.from({ length: WINDOW }, (_, k) => sales.get(addDays(since, k)) ?? 0);
      const d = demandStats(daily);
      const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(it.supplier_id) as Row;
      const r = replenish({ onHand: it.on_hand, onOrder: onOrder(it.sku), mean: d.mean, sd: d.sd, leadDays: sup.lead_days, reviewDays: it.review_days, serviceLevel: it.service_level, moq: it.moq, lot: it.lot, ...(it.max_stock !== null ? { maxStock: it.max_stock } : {}) });
      return { sku: it.sku, name: it.name, supplierId: it.supplier_id, status: r.shouldOrder ? ('order' as const) : ('ok' as const), qty: r.qty, position: r.position, reorderPoint: Math.round(r.reorderPoint * 10) / 10, orderUpTo: Math.round(r.orderUpTo * 10) / 10, meanDaily: Math.round(d.mean * 100) / 100, ...(r.blockedBy ? { blockedBy: r.blockedBy } : {}) };
    });
  };
  const proposalsCsv = (asOf?: string) => stringifyCsv([['商品', '名称', '状態', '提案数', '在庫ポジション', '発注点'], ...proposals(asOf).map((p) => [p.sku, p.name, p.status, 'qty' in p ? p.qty : '', 'position' in p ? p.position : '', 'reorderPoint' in p ? p.reorderPoint : ''])], { bom: true, guardFormulas: true });

  const createPo = (a: Actor, i: { supplierId: number; lines: { sku: string; qty: number }[] }) => write(a, () => {
    if (!db.prepare('SELECT 1 FROM suppliers WHERE id = ?').get(i.supplierId)) throw new AppError('invalid', '仕入先が見つかりません');
    const seen = new Set<string>();
    for (const l of i.lines) {
      const it = item(l.sku);
      if (it.supplier_id !== i.supplierId) throw new AppError('invalid', `この仕入先の商品ではありません: ${l.sku}`);
      if (seen.has(l.sku)) throw new AppError('invalid', `商品が重複しています: ${l.sku}`);
      seen.add(l.sku);
      if (l.qty % it.lot !== 0 || l.qty < it.moq) throw new AppError('invalid', `発注数はロット(${it.lot})の倍数で、最小発注数(${it.moq})以上にしてください: ${l.sku}`);
    }
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'PO', period: 'month', width: 4 }, now());
    db.prepare("INSERT INTO purchase_orders (id, number, supplier_id, status, created_at) VALUES (?, ?, ?, 'draft', ?)").run(id, number, i.supplierId, now().toISOString());
    for (const l of i.lines) db.prepare('INSERT INTO po_lines (po_id, sku, qty) VALUES (?, ?, ?)').run(id, l.sku, l.qty);
    return { id, number };
  });
  /** 発注の確定。入荷予定日は、締め時刻(日本時間)までなら当日、過ぎたか休業日なら次の営業日を起点に、リードタイム(営業日)後。 */
  const place = (a: Actor, id: string) => write(a, () => {
    const r = po(id);
    const next = move(r, 'place');
    const sup = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(r.supplier_id) as Row;
    let base = today();
    if (!isBusinessDay(base)) base = addBusinessDays(base, 0);
    else if (jstHour() >= sup.cutoff_hour) base = addBusinessDays(base, 1);
    const eta = addBusinessDays(base, sup.lead_days);
    db.prepare('UPDATE purchase_orders SET status = ?, ordered_at = ?, eta = ? WHERE id = ?').run(next, now().toISOString(), eta, id);
    return { status: next, eta };
  });
  const cancel = (a: Actor, id: string) => write(a, () => { const r = po(id); db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(move(r, 'cancel'), id); return { status: 'cancelled' }; });
  /** 入荷。receiptNo(納品書の番号)が同じなら二重に取り込まない。発注数を超える入荷は 422。 */
  const receive = (a: Actor, id: string, i: { receiptNo: string; lines: { sku: string; qty: number }[] }) => write(a, () => {
    const r = po(id);
    if (db.prepare('SELECT 1 FROM receipts WHERE receipt_no = ?').get(i.receiptNo)) throw new AppError('conflict', 'この納品書はすでに取り込み済みです');
    if (r.status !== 'ordered' && r.status !== 'partial') throw new AppError('conflict', `「${r.status}」の発注には入荷できません`);
    for (const l of i.lines) {
      const line = db.prepare('SELECT * FROM po_lines WHERE po_id = ? AND sku = ?').get(id, l.sku) as Row | undefined;
      if (!line) throw new AppError('invalid', `この発注に無い商品です: ${l.sku}`);
      if (line.received + l.qty > line.qty) throw new AppError('invalid', `発注数を超える入荷です: ${l.sku}`, { remaining: line.qty - line.received });
      db.prepare('UPDATE po_lines SET received = received + ? WHERE po_id = ? AND sku = ?').run(l.qty, id, l.sku);
      db.prepare('UPDATE items SET on_hand = on_hand + ? WHERE sku = ?').run(l.qty, l.sku);
    }
    db.prepare('INSERT INTO receipts (receipt_no, po_id, received_at) VALUES (?, ?, ?)').run(i.receiptNo, id, now().toISOString());
    const open = (db.prepare('SELECT COUNT(*) AS n FROM po_lines WHERE po_id = ? AND received < qty').get(id) as Row).n;
    const next = move(r, open === 0 ? 'receive_all' : 'receive_part');
    db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(next, id);
    return { status: next };
  });
  return { addSupplier, addItem, sell, count, position, proposals, proposalsCsv, createPo, place, cancel, receive };
}
