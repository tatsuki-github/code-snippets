import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { toJstDate } from './lib/jpHolidays';
import { planLoad, type Item, type Vehicle } from './lib/binPack';
import { tieredCharge, type Tier } from './lib/tieredPricing';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'draft' | 'confirmed' | 'cancelled';
const flow = defineMachine<Status, 'confirm' | 'cancel', undefined>({
  initial: 'draft', final: ['cancelled'],
  transitions: [{ from: 'draft', event: 'confirm', to: 'confirmed' }, { from: ['draft', 'confirmed'], event: 'cancel', to: 'cancelled' }],
});

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const setting = (k: string) => (db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as Row).value as string;
  const plan = (id: string) => { const r = db.prepare('SELECT * FROM plans WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '計画が見つかりません'); return r; };
  const move = (r: Row, e: 'confirm' | 'cancel'): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の計画では、この操作はできません`); throw err; }
  };
  /** 運賃 = (車両の基本運賃 + 距離の段階料金) × (1 + 燃料サーチャージ)。端数は切り捨て。 */
  const freightOf = (vehicleCost: number, distanceKm: number) => {
    const dist = tieredCharge(distanceKm, JSON.parse(setting('distance_tiers')) as Tier[]).charge;
    return Math.floor(((vehicleCost + dist) * (100 + Number(setting('fuel_surcharge_pct')))) / 100);
  };

  const addShipment = (a: Actor, i: { consignee: string; distanceKm: number; deliverOn: string; items: { id: string; weight: number; volume: number; group?: string; noMixWith?: string[] }[] }) => write(a, () => {
    const ids = new Set(i.items.map((x) => x.id));
    if (ids.size !== i.items.length) throw new AppError('invalid', '荷物の ID が重複しています');
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'SH', period: 'month', width: 5 }, now());
    db.prepare("INSERT INTO shipments (id, number, consignee, distance_km, deliver_on, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)").run(id, number, i.consignee, i.distanceKm, i.deliverOn, now().toISOString());
    for (const it of i.items) db.prepare('INSERT INTO shipment_items (shipment_id, item_id, weight, volume, grp, no_mix) VALUES (?, ?, ?, ?, ?, ?)').run(id, it.id, it.weight, it.volume, it.group ?? null, it.noMixWith ? JSON.stringify(it.noMixWith) : null);
    return { id, number };
  });

  /**
   * 積載計画。配送先(出荷)ごとに車両を分け(別の届け先の荷物は同じ車両に混ぜない)、出荷の中の荷物を重量・容積・混載禁止で振り分ける。
   * 載らない荷物があれば計画は作らず 422。計画に入れた出荷は 'planned' になり、別の計画に二重に入れない。
   */
  const createPlan = (a: Actor, shipmentIds: string[]) => write(a, () => {
    if (new Set(shipmentIds).size !== shipmentIds.length) throw new AppError('invalid', '出荷が重複しています');
    const vehicles = (db.prepare('SELECT * FROM vehicles ORDER BY type').all() as Row[]).map((v): Vehicle => ({ type: v.type, maxWeight: v.max_weight, maxVolume: v.max_volume, cost: v.base_cost }));
    const loads: { shipment: Row; load: ReturnType<typeof planLoad>['loads'][number] }[] = [];
    let deliverOn: string | null = null;
    for (const sid of [...shipmentIds].sort()) {
      const s = db.prepare('SELECT * FROM shipments WHERE id = ?').get(sid) as Row | undefined;
      if (!s) throw new AppError('not_found', `出荷が見つかりません: ${sid}`);
      if (s.status !== 'open') throw new AppError('conflict', `すでに計画に入っています: ${s.number}`);
      if (deliverOn !== null && s.deliver_on !== deliverOn) throw new AppError('invalid', '配送日が違う出荷は同じ計画にできません');
      deliverOn = s.deliver_on;
      const items: Item[] = (db.prepare('SELECT * FROM shipment_items WHERE shipment_id = ? ORDER BY item_id').all(sid) as Row[]).map((r) => ({ id: r.item_id, weight: r.weight, volume: r.volume, ...(r.grp ? { group: r.grp } : {}), ...(r.no_mix ? { noMixWith: JSON.parse(r.no_mix) } : {}) }));
      const p = planLoad(items, vehicles);
      if (p.unplaced.length) throw new AppError('invalid', `載せられない荷物があります: ${s.number}`, { shipment: s.number, unplaced: p.unplaced.map((u) => ({ id: u.item.id, reason: u.reason })) });
      for (const l of p.loads) loads.push({ shipment: s, load: l });
    }
    if (!loads.length) throw new AppError('invalid', '出荷を指定してください');
    const id = randomUUID();
    const { number } = issueNumber(db, { prefix: 'PL', period: 'month', width: 4 }, now());
    const freights = loads.map(({ shipment, load }) => freightOf(load.vehicle.cost, shipment.distance_km));
    const total = freights.reduce((x, y) => x + y, 0);
    db.prepare("INSERT INTO plans (id, number, deliver_on, status, total, created_at) VALUES (?, ?, ?, 'draft', ?, ?)").run(id, number, deliverOn!, total, now().toISOString());
    loads.forEach(({ shipment, load }, idx) => {
      db.prepare('INSERT INTO plan_loads (plan_id, load_no, vehicle, weight, volume, freight) VALUES (?, ?, ?, ?, ?, ?)').run(id, idx + 1, load.vehicle.type, load.weight, load.volume, freights[idx]!);
      for (const it of load.items) db.prepare('INSERT INTO plan_load_items (plan_id, load_no, shipment_id, item_id) VALUES (?, ?, ?, ?)').run(id, idx + 1, shipment.id, it.id);
    });
    for (const sid of shipmentIds) db.prepare("UPDATE shipments SET status = 'planned' WHERE id = ?").run(sid);
    return get(id);
  });
  const get = (id: string) => {
    const p = plan(id);
    const loads = (db.prepare('SELECT * FROM plan_loads WHERE plan_id = ? ORDER BY load_no').all(id) as Row[]).map((l) => ({
      no: l.load_no, vehicle: l.vehicle, weight: l.weight, volume: l.volume, freight: l.freight,
      items: (db.prepare('SELECT i.item_id AS itemId, s.number AS shipment FROM plan_load_items i JOIN shipments s ON s.id = i.shipment_id WHERE i.plan_id = ? AND i.load_no = ? ORDER BY s.number, i.item_id').all(id, l.load_no) as Row[]),
    }));
    return { id, number: p.number, deliverOn: p.deliver_on, status: p.status, total: p.total, loads };
  };
  const confirm = (a: Actor, id: string) => write(a, () => {
    const p = plan(id);
    if (p.deliver_on < today()) throw new AppError('invalid', '配送日を過ぎた計画は確定できません');
    db.prepare('UPDATE plans SET status = ? WHERE id = ?').run(move(p, 'confirm'), id);
    return get(id);
  });
  /** 取り消し。出荷を未計画(open)に戻す。 */
  const cancel = (a: Actor, id: string) => write(a, () => {
    const p = plan(id);
    db.prepare('UPDATE plans SET status = ? WHERE id = ?').run(move(p, 'cancel'), id);
    db.prepare("UPDATE shipments SET status = 'open' WHERE id IN (SELECT DISTINCT shipment_id FROM plan_load_items WHERE plan_id = ?)").run(id);
    return get(id);
  });
  const csv = (id: string) => stringifyCsv([['便', '車種', '重量(kg)', '容積(L)', '運賃(円)', '荷物数'], ...get(id).loads.map((l) => [l.no, l.vehicle, l.weight, l.volume, l.freight, l.items.length])], { bom: true });
  return { addShipment, createPlan, get, confirm, cancel, csv };
}
