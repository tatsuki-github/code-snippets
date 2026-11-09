import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { checkTariff, immediateCost, planSite, type Tariff } from './lib/chargePlan';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const jstIso = (ms: number) => `${new Date(ms + 9 * 3600_000).toISOString().slice(0, 16)}+09:00`;
const r2 = (x: number) => Math.round(x * 100) / 100;
const MAX_NEED_KWH = 200; const MAX_HOURS = 24; const DEFAULT_EFF = 0.9;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const settings = () => { const s = db.prepare('SELECT * FROM settings WHERE id = 1').get() as Row; return { siteKw: s.site_kw as number, tariff: JSON.parse(s.tariff_json) as Tariff }; };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
  const session = (id: number) => { const r = db.prepare('SELECT * FROM charge_sessions WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '充電の予約が見つかりません'); return r; };

  const setSettings = (a: Actor, i: { siteKw: number; tariff: Tariff }) => write(a, () => {
    adminOnly(a); range(() => checkTariff(i.tariff));
    db.prepare('UPDATE settings SET site_kw = ?, tariff_json = ? WHERE id = 1').run(i.siteKw, JSON.stringify(i.tariff));
    return i;
  });
  const getSettings = () => settings();
  const addCharger = (a: Actor, i: { name: string; maxKw: number }) => write(a, () => {
    adminOnly(a);
    try { return { id: Number(db.prepare('INSERT INTO chargers (name, max_kw) VALUES (?, ?)').run(i.name, i.maxKw).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の充電器があります'); throw e; }
  });

  /** 充電の予約(差し込み〜出発、電池に入れたい量)。同じ充電器で時間が重なる予約・過去の出発・24 時間を超える枠は不可 */
  const request = (a: Actor, i: { chargerId: number; vehicle: string; needKwh: number; plugAt: string; readyBy: string; efficiency?: number }) => write(a, () => {
    const c = db.prepare('SELECT * FROM chargers WHERE id = ?').get(i.chargerId) as Row | undefined;
    if (!c || !c.active) throw new AppError('not_found', '充電器が見つかりません');
    const plug = Date.parse(i.plugAt); const ready = Date.parse(i.readyBy);
    if (ready <= plug) throw new AppError('invalid', '出発は差し込みより後にしてください');
    if (ready - plug > MAX_HOURS * 3600_000) throw new AppError('invalid', `枠は ${MAX_HOURS} 時間までです`);
    if (ready <= now().getTime()) throw new AppError('invalid', '出発が過去です');
    if (i.needKwh > MAX_NEED_KWH) throw new AppError('invalid', `一度に充電できるのは ${MAX_NEED_KWH} kWh までです`);
    const clash = db.prepare("SELECT id FROM charge_sessions WHERE charger_id = ? AND status IN ('requested', 'planned') AND plug_at < ? AND ready_by > ?").get(i.chargerId, ready, plug);
    if (clash) throw new AppError('conflict', 'この充電器は時間が重なる予約があります');
    return { id: Number(db.prepare('INSERT INTO charge_sessions (charger_id, vehicle, need_kwh, efficiency, plug_at, ready_by, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)').run(i.chargerId, i.vehicle, i.needKwh, i.efficiency ?? DEFAULT_EFF, plug, ready, a.userId).lastInsertRowid) };
  });
  const cancel = (a: Actor, id: number) => write(a, () => {
    const s = session(id);
    if (!['requested', 'planned'].includes(s.status)) throw new AppError('conflict', `${s.status} の予約は取り消せません`);
    db.prepare("UPDATE charge_sessions SET status = 'cancelled' WHERE id = ?").run(id);
    db.prepare('DELETE FROM plan_slots WHERE session_id = ?').run(id);
    return { id, status: 'cancelled' };
  });

  /**
   * 計画の実行(管理者)。出発が [from, to] にある未完了の予約をまとめて、拠点の上限と時間帯別料金で安い時間に割り当てる(何度実行しても同じ)。
   * 間に合わない予約は requested のまま shortfall を返す。すぐ充電した場合の費用との差を節約額として返す
   */
  const runPlan = (a: Actor, i: { from: string; to: string }) => write(a, () => {
    adminOnly(a);
    const from = Date.parse(i.from); const to = Date.parse(i.to);
    if (to < from) throw new AppError('invalid', '期間が逆です');
    const { siteKw, tariff } = settings();
    const rows = db.prepare("SELECT s.*, c.max_kw, c.name AS charger FROM charge_sessions s JOIN chargers c ON c.id = s.charger_id WHERE s.status IN ('requested', 'planned') AND s.ready_by >= ? AND s.ready_by <= ? AND s.ready_by > ? ORDER BY s.id").all(from, to, now().getTime()) as Row[];
    const reqs = rows.map((r) => ({ id: String(r.id), needKwh: r.need_kwh as number, powerKw: r.max_kw as number, plugAt: r.plug_at as number, readyBy: r.ready_by as number, efficiency: r.efficiency as number }));
    const { plans, peakKw } = range(() => planSite(reqs, tariff, { siteKw }));
    const items = rows.map((r) => {
      const p = plans[String(r.id)]!;
      const imm = immediateCost(reqs.find((x) => x.id === String(r.id))!, tariff);
      db.prepare('DELETE FROM plan_slots WHERE session_id = ?').run(r.id);
      for (const s of p.slots) db.prepare('INSERT INTO plan_slots (session_id, start_ms, end_ms, kwh, yen) VALUES (?, ?, ?, ?, ?)').run(r.id, s.start, s.end, s.kwh, s.yen);
      db.prepare('UPDATE charge_sessions SET status = ?, shortfall_kwh = ?, immediate_cost = ? WHERE id = ?').run(p.shortfallKwh > 0 ? 'requested' : 'planned', p.shortfallKwh, imm.cost, r.id);
      return { sessionId: r.id, vehicle: r.vehicle, charger: r.charger, gridKwh: p.gridKwh, cost: p.cost, immediateCost: imm.cost, saving: r2(imm.cost - p.cost), shortfallKwh: p.shortfallKwh, status: p.shortfallKwh > 0 ? 'requested' : 'planned' };
    });
    return { items, totals: { cost: r2(items.reduce((s, x) => s + x.cost, 0)), saving: r2(items.reduce((s, x) => s + x.saving, 0)) }, peakKw, siteKw };
  });
  const get = (id: number) => {
    const s = session(id);
    const slots = (db.prepare('SELECT start_ms, end_ms, kwh, yen FROM plan_slots WHERE session_id = ? ORDER BY start_ms').all(id) as Row[]).map((x) => ({ start: jstIso(x.start_ms), end: jstIso(x.end_ms), kwh: x.kwh, yen: x.yen }));
    return { id, vehicle: s.vehicle, status: s.status, needKwh: s.need_kwh, plugAt: jstIso(s.plug_at), readyBy: jstIso(s.ready_by), shortfallKwh: s.shortfall_kwh, immediateCost: s.immediate_cost, billedYen: s.billed_yen, slots };
  };
  /** 完了と請求: 実際に使った電力量(系統側)を、計画のスロットの比で配分し、単価をかけて円未満を四捨五入する */
  const complete = (a: Actor, id: number, gridKwh: number) => write(a, () => {
    const s = session(id);
    if (s.status !== 'planned') throw new AppError('conflict', '計画済みの予約だけ完了にできます');
    const slots = db.prepare('SELECT kwh, yen FROM plan_slots WHERE session_id = ?').all(id) as Row[];
    const planned = slots.reduce((t, x) => t + x.kwh, 0);
    if (gridKwh > planned * 1.5) throw new AppError('invalid', '計画の 1.5 倍を超える電力量は受け付けません');
    const scale = gridKwh / planned;
    const billed = Math.round(slots.reduce((t, x) => t + x.kwh * scale * x.yen, 0));
    db.prepare("UPDATE charge_sessions SET status = 'completed', billed_yen = ? WHERE id = ?").run(billed, id);
    return { id, gridKwh, billedYen: billed };
  });
  return { setSettings, getSettings, addCharger, request, cancel, runPlan, get, complete };
}
