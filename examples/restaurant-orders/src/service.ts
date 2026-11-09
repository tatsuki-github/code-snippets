import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { summarizeInvoice } from './lib/jpTax';
import { collect, splitByItems, splitEven, splitWeighted } from './lib/billSplit';
import { IDEMPOTENCY_SQL, sqliteIdempotency } from './lib/sqliteIdempotency';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'manager' | 'waiter' };
type Row = Record<string, any>;
type LineStatus = 'ordered' | 'cooking' | 'served' | 'cancelled';
type LineEvent = 'start' | 'serve' | 'cancel';

/** 注文の明細の状態。調理を始めた後の取り消しは管理者だけ(作ってしまった料理のロス判断) */
export const lineMachine = defineMachine<LineStatus, LineEvent, { role: Actor['role'] }>({
  initial: 'ordered', final: ['served', 'cancelled'],
  transitions: [
    { from: 'ordered', event: 'start', to: 'cooking' },
    { from: ['ordered', 'cooking'], event: 'serve', to: 'served' },
    { from: 'ordered', event: 'cancel', to: 'cancelled' },
    { from: 'cooking', event: 'cancel', to: 'cancelled', guard: (c) => c.role === 'manager' || '調理中の取り消しは管理者のみです' },
  ],
});

/** 税率: 店内は 10%。テイクアウトは飲食料品が 8%(酒類は 10%) */
export const rateOf = (service: string, alcohol: number) => (service === 'takeout' && !alcohol ? 8 : 10);

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  db.exec(IDEMPOTENCY_SQL);
  const idem = sqliteIdempotency(db, { now: () => now().getTime() });
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const managerOnly = (a: Actor) => { if (a.role !== 'manager') throw new AppError('forbidden', '管理者のみの操作です'); };
  const unique = <T>(fn: () => T, msg: string) => { try { return fn(); } catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', msg); throw e; } };
  const visit = (id: number) => { const r = db.prepare('SELECT * FROM visits WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '来店が見つかりません'); return r; };
  const openVisit = (id: number) => { const v = visit(id); if (v.status !== 'open') throw new AppError('conflict', '会計済み(または取消済み)の来店です'); return v; };

  const addMenuItem = (a: Actor, i: { name: string; priceExcl: number; station: 'kitchen' | 'drink'; alcohol?: boolean }) => write(a, () => {
    managerOnly(a);
    return unique(() => ({ id: Number(db.prepare('INSERT INTO menu_items (name, price_excl, station, alcohol) VALUES (?, ?, ?, ?)').run(i.name, i.priceExcl, i.station, i.alcohol ? 1 : 0).lastInsertRowid) }), '同じ名前のメニューがあります');
  });
  const updateMenuItem = (a: Actor, id: number, i: { priceExcl?: number; active?: boolean }) => write(a, () => {
    managerOnly(a);
    const m = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(id) as Row | undefined;
    if (!m) throw new AppError('not_found', 'メニューが見つかりません');
    db.prepare('UPDATE menu_items SET price_excl = ?, active = ? WHERE id = ?').run(i.priceExcl ?? m.price_excl, i.active === undefined ? m.active : i.active ? 1 : 0, id);
    return { id };
  });
  const listMenu = () => (db.prepare('SELECT * FROM menu_items WHERE active = 1 ORDER BY station, id').all() as Row[]).map((m) => ({ id: m.id, name: m.name, priceExcl: m.price_excl, station: m.station, alcohol: !!m.alcohol }));
  const addTable = (a: Actor, i: { label: string; seats: number }) => write(a, () => { managerOnly(a); return unique(() => ({ id: Number(db.prepare('INSERT INTO tables (label, seats) VALUES (?, ?)').run(i.label, i.seats).lastInsertRowid) }), '同じ名前の席があります'); });

  const open = (a: Actor, i: { tableId: number; guests: number; service?: 'dine_in' | 'takeout' }) => write(a, () => {
    const t = db.prepare('SELECT * FROM tables WHERE id = ?').get(i.tableId) as Row | undefined;
    if (!t) throw new AppError('not_found', '席が見つかりません');
    if (i.guests > t.seats * 2) throw new AppError('invalid', '人数が席数に対して多すぎます');
    return unique(() => ({ id: Number(db.prepare('INSERT INTO visits (table_id, guests, service, opened_at) VALUES (?, ?, ?, ?)').run(i.tableId, i.guests, i.service ?? 'dine_in', now().toISOString()).lastInsertRowid) }), 'この席は使用中です');
  });

  /** 注文。同じ Idempotency-Key の再送は、同じ内容なら前回の結果を返す(ハンディの二度押し・再送で重複させない) */
  const order = (a: Actor, visitId: number, items: { menuItemId: number; qty: number; note?: string }[], key?: string) => {
    const run = () => write(a, () => {
      openVisit(visitId);
      const ids: number[] = [];
      for (const it of items) {
        const m = db.prepare('SELECT * FROM menu_items WHERE id = ?').get(it.menuItemId) as Row | undefined;
        if (!m || !m.active) throw new AppError('invalid', `メニューが見つかりません: ${it.menuItemId}`);
        ids.push(Number(db.prepare('INSERT INTO order_lines (visit_id, menu_item_id, name, unit_price_excl, alcohol, station, qty, note, ordered_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .run(visitId, m.id, m.name, m.price_excl, m.alcohol, m.station, it.qty, it.note ?? null, now().toISOString()).lastInsertRowid));
      }
      return { lineIds: ids };
    });
    if (!key) return { ...run(), replayed: false };
    const r = idem.run(`user:${a.userId}`, key, JSON.stringify({ visitId, items }), run);
    return { ...r.value, replayed: r.replayed };
  };
  const lineEvent = (a: Actor, lineId: number, event: LineEvent) => write(a, () => {
    const l = db.prepare('SELECT * FROM order_lines WHERE id = ?').get(lineId) as Row | undefined;
    if (!l) throw new AppError('not_found', '明細が見つかりません');
    let to: LineStatus;
    try { to = lineMachine.next(l.status, event, { role: a.role }); }
    catch (e) { if (e instanceof TransitionError) throw new AppError(e.code === 'guard_failed' ? 'forbidden' : 'conflict', e.message); throw e; }
    // 現在の状態が読んだときのままのときだけ更新(同時に別の端末が進めていたら 409)
    if (db.prepare('UPDATE order_lines SET status = ? WHERE id = ? AND status = ?').run(to, lineId, l.status).changes !== 1) throw new AppError('conflict', '別の端末で更新されています');
    return { id: lineId, status: to };
  });
  /** 厨房・ドリンクの画面: 未提供の明細を古い順に */
  const kitchen = (station: 'kitchen' | 'drink') => (db.prepare(`SELECT l.id, t.label AS "table", l.name, l.qty, l.note, l.status, l.ordered_at AS orderedAt FROM order_lines l JOIN visits v ON v.id = l.visit_id JOIN tables t ON t.id = v.table_id
    WHERE l.station = ? AND l.status IN ('ordered', 'cooking') AND v.status = 'open' ORDER BY l.ordered_at, l.id`).all(station) as Row[]);

  /** 会計。税率別に合計して消費税を出す(端数は税率ごとの合計に対して切り捨て)。取り消した明細は含めない */
  const bill = (visitId: number) => {
    const v = visit(visitId);
    const lines = (db.prepare("SELECT * FROM order_lines WHERE visit_id = ? AND status != 'cancelled' ORDER BY id").all(visitId) as Row[]).map((l): Row => ({ ...l, rate: rateOf(v.service, l.alcohol), excl: l.unit_price_excl * l.qty }));
    const inv = summarizeInvoice(lines.map((l) => ({ amount: l.excl, rate: l.rate })), { priceMode: 'exclusive' });
    const pending = lines.filter((l) => l.status !== 'served').length;
    return { visitId, service: v.service, status: v.status, lines: lines.map((l) => ({ id: l.id, name: l.name, qty: l.qty, amountExcl: l.excl, rate: l.rate, status: l.status })), byRate: inv.byRate, subtotal: inv.subtotal, tax: inv.tax, total: inv.total, pendingLines: pending, _lines: lines };
  };
  const publicBill = (visitId: number) => { const { _lines, ...b } = bill(visitId); void _lines; return b; };

  /** 割り勘: 均等・重みつき・品目ごと(食べた人)。集金額は unit 円に切り上げ、payer(幹事)が差額を持って総額と一致させる */
  type SplitIn = { mode: 'even' | 'weighted' | 'items'; people: string[]; weights?: number[]; items?: { lineId: number; eaters?: string[] }[]; unit?: number; payer?: string };
  const split = (visitId: number, i: SplitIn) => {
    const b = bill(visitId);
    if (new Set(i.people).size !== i.people.length) throw new AppError('invalid', '名前が重複しています');
    const guard = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
    let shares: number[];
    if (i.mode === 'even') shares = guard(() => splitEven(b.total, i.people.length));
    else if (i.mode === 'weighted') {
      if (!i.weights || i.weights.length !== i.people.length) throw new AppError('invalid', 'weights は人数と同じ数で指定してください');
      shares = guard(() => splitWeighted(b.total, i.weights!));
    } else {
      // 税率ごとの税込合計を、その税率の明細へ税抜額の比で配り(端数も合計に一致)、品目ごとの税込額にする
      const amount = new Map<number, number>();
      for (const r of b.byRate) {
        const ls = b._lines.filter((l) => l.rate === r.rate && l.excl > 0);
        if (ls.length === 0) continue;
        const parts = splitWeighted(r.total, ls.map((l) => l.excl));
        ls.forEach((l, k) => amount.set(l.id, parts[k]!));
      }
      const eaters = new Map((i.items ?? []).map((x) => [x.lineId, x.eaters]));
      for (const x of i.items ?? []) if (!b._lines.some((l) => l.id === x.lineId)) throw new AppError('invalid', `明細が見つかりません: ${x.lineId}`);
      const r = guard(() => splitByItems(b._lines.map((l) => ({ amount: amount.get(l.id) ?? 0, eaters: eaters.get(l.id) })), i.people));
      shares = i.people.map((p) => r.shares[p]!);
    }
    const payerIdx = i.payer === undefined ? undefined : i.people.indexOf(i.payer);
    if (payerIdx === -1) throw new AppError('invalid', '幹事が参加者にいません');
    const c = guard(() => collect(shares, { unit: i.unit ?? 1, payer: payerIdx }));
    return { total: b.total, people: i.people.map((p, k) => ({ name: p, share: shares[k], collect: c.amounts[k] })), surplus: c.surplus };
  };

  /** 支払い。Idempotency-Key 必須(二重請求の防止)。未提供の明細が残っていれば 409。金額が会計と違えば 422 */
  const pay = (a: Actor, visitId: number, i: { method: 'cash' | 'card'; amount: number }, key: string) => {
    const r = idem.run(`user:${a.userId}`, key, JSON.stringify({ visitId, ...i }), () => write(a, () => {
      openVisit(visitId);
      const b = bill(visitId);
      if (b.lines.length === 0) throw new AppError('invalid', '注文がありません');
      if (b.pendingLines > 0) throw new AppError('conflict', `未提供の注文が ${b.pendingLines} 件あります`);
      if (i.amount !== b.total) throw new AppError('invalid', `金額が会計と一致しません(会計 ${b.total} 円)`);
      db.prepare('INSERT INTO payments (visit_id, method, amount, tax_json, paid_at) VALUES (?, ?, ?, ?, ?)').run(visitId, i.method, i.amount, JSON.stringify(b.byRate), now().toISOString());
      db.prepare("UPDATE visits SET status = 'paid', closed_at = ? WHERE id = ?").run(now().toISOString(), visitId);
      return { visitId, paid: i.amount, byRate: b.byRate };
    }));
    return { ...r.value, replayed: r.replayed };
  };
  const voidVisit = (a: Actor, visitId: number) => write(a, () => {
    managerOnly(a); openVisit(visitId);
    db.prepare("UPDATE order_lines SET status = 'cancelled' WHERE visit_id = ? AND status IN ('ordered', 'cooking')").run(visitId);
    db.prepare("UPDATE visits SET status = 'void', closed_at = ? WHERE id = ?").run(now().toISOString(), visitId);
    return { visitId };
  });
  return { addMenuItem, updateMenuItem, listMenu, addTable, open, order, lineEvent, kitchen, bill: publicBill, split, pay, voidVisit };
}
