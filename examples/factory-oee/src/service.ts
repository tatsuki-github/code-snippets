import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, toJstDate } from './lib/jpHolidays';
import { calcOee, mergeIntervals, minutesOf, paretoLosses, plannedMinutes } from './lib/oee';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const iso = (date: string, hm: string) => `${date}T${hm}:00+09:00`;
const r4 = (x: number) => Math.round(x * 10000) / 10000;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const machine = (id: number) => { const r = db.prepare('SELECT * FROM machines WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '設備が見つかりません'); return r; };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };
  const checkDate = (d: string) => { const t = Date.parse(`${d}T00:00:00Z`); if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== d) throw new AppError('invalid', `日付が正しくありません: ${d}`); };
  const shiftOf = (m: Row, date: string) => ({ start: iso(date, m.shift_start), end: iso(date, m.shift_end), breaks: (JSON.parse(m.breaks_json) as { start: string; end: string }[]).map((b) => ({ start: iso(date, b.start), end: iso(date, b.end) })) });

  const addMachine = (a: Actor, i: { name: string; line: string; idealCycleSec: number; shiftStart: string; shiftEnd: string; breaks?: { start: string; end: string }[] }) => write(a, () => {
    adminOnly(a);
    if (i.shiftEnd <= i.shiftStart) throw new AppError('invalid', '終業は始業より後にしてください');
    for (const b of i.breaks ?? []) if (b.end <= b.start || b.start < i.shiftStart || b.end > i.shiftEnd) throw new AppError('invalid', `計画停止が稼働計画の外です: ${b.start}-${b.end}`);
    try { return { id: Number(db.prepare('INSERT INTO machines (name, line, ideal_cycle_sec, shift_start, shift_end, breaks_json) VALUES (?, ?, ?, ?, ?, ?)').run(i.name, i.line, i.idealCycleSec, i.shiftStart, i.shiftEnd, JSON.stringify(i.breaks ?? [])).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の設備があります'); throw e; }
  });
  /** 停止の記録。日本時間の日付の稼働計画の外は切り取らず、記録のまま保存する(集計時に切り取る)。同じ設備で重なる停止は 409 */
  const addDowntime = (a: Actor, machineId: number, i: { start: string; end: string; reason: string }) => write(a, () => {
    machine(machineId);
    const s = Date.parse(i.start), e = Date.parse(i.end);
    if (!(e > s)) throw new AppError('invalid', '終了は開始より後にしてください');
    if (e > now().getTime() + 60_000) throw new AppError('invalid', '終了が未来です');
    if (db.prepare('SELECT 1 FROM downtimes WHERE machine_id = ? AND start_ms < ? AND end_ms > ?').get(machineId, e, s)) throw new AppError('conflict', '時間が重なる停止がすでにあります');
    return { id: Number(db.prepare('INSERT INTO downtimes (machine_id, start_ms, end_ms, reason, recorded_by) VALUES (?, ?, ?, ?, ?)').run(machineId, s, e, i.reason, a.userId).lastInsertRowid) };
  });
  const setProduction = (a: Actor, machineId: number, i: { date: string; total: number; good: number }) => write(a, () => {
    machine(machineId); checkDate(i.date);
    if (i.date > today()) throw new AppError('invalid', '日付が未来です');
    if (i.good > i.total) throw new AppError('invalid', '良品数が総生産数を超えています');
    db.prepare('INSERT INTO production (machine_id, date, total, good) VALUES (?, ?, ?, ?) ON CONFLICT (machine_id, date) DO UPDATE SET total = excluded.total, good = excluded.good').run(machineId, i.date, i.total, i.good);
    return { date: i.date };
  });

  /** 設備 1 台・1 日の OEE。停止は稼働計画の中に切り取り、計画停止(昼休み)と重なる分は引く */
  const machineDay = (m: Row, date: string) => {
    const sh = shiftOf(m, date);
    const planned = plannedMinutes(sh, sh.breaks);
    const evs = (db.prepare('SELECT start_ms AS start, end_ms AS end, reason FROM downtimes WHERE machine_id = ? AND end_ms > ? AND start_ms < ?').all(m.id, Date.parse(sh.start), Date.parse(sh.end)) as Row[]);
    const breaks = mergeIntervals(sh.breaks, sh);
    const downIv = mergeIntervals(evs.map((e) => ({ start: e.start, end: e.end })), sh);
    // 計画停止と重なる停止は二重に数えない: (停止 ∪ 計画停止) − 計画停止
    const downMin = Math.round((minutesOf(mergeIntervals([...downIv, ...breaks])) - minutesOf(breaks)) * 100) / 100;
    const prod = db.prepare('SELECT total, good FROM production WHERE machine_id = ? AND date = ?').get(m.id, date) as Row | undefined;
    const reasons = evs.map((e) => ({ reason: e.reason as string, minutes: minutesOf(mergeIntervals([{ start: e.start, end: e.end }], sh)) }));
    return { planned, downMin, total: prod?.total ?? 0, good: prod?.good ?? 0, reported: !!prod, reasons };
  };
  /** その日の OEE。設備ごとと、ライン別(率を平均せず、時間と個数の合計から求める) */
  const oee = (date: string) => {
    checkDate(date);
    const machines = (db.prepare('SELECT * FROM machines WHERE active = 1 ORDER BY id').all() as Row[]).map((m) => ({ m, d: machineDay(m, date) }));
    const per = machines.map(({ m, d }) => ({ machineId: m.id, name: m.name, line: m.line, plannedMin: d.planned, downtimeMin: d.downMin, total: d.total, good: d.good, reported: d.reported, ...(d.reported ? range(() => calcOee({ plannedMin: d.planned, downtimeMin: d.downMin, idealCycleSec: m.ideal_cycle_sec, totalCount: d.total, goodCount: d.good })) : { oee: null }) }));
    const lines = [...new Set(machines.map(({ m }) => m.line as string))].map((line) => {
      const ms = machines.filter(({ m, d }) => m.line === line && d.reported);
      if (!ms.length) return { line, oee: null };
      const planned = ms.reduce((s, { d }) => s + d.planned, 0), down = ms.reduce((s, { d }) => s + d.downMin, 0), run = planned - down;
      const ideal = ms.reduce((s, { m, d }) => s + (m.ideal_cycle_sec * d.total) / 60, 0);
      const wTotal = ms.reduce((s, { m, d }) => s + m.ideal_cycle_sec * d.total, 0), wGood = ms.reduce((s, { m, d }) => s + m.ideal_cycle_sec * d.good, 0);
      const availability = run / planned, performance = run === 0 ? 0 : ideal / run, quality = wTotal === 0 ? 0 : wGood / wTotal;
      return { line, availability: r4(availability), performance: r4(performance), quality: r4(quality), oee: r4(availability * performance * quality) };
    });
    return { date, machines: per, lines };
  };
  const pareto = (machineId: number, from: string, to: string) => {
    const m = machine(machineId); checkDate(from); checkDate(to);
    if (to < from) throw new AppError('invalid', '期間が逆です');
    const all = []; for (let d = from; d <= to; d = addDays(d, 1)) all.push(...machineDay(m, d).reasons);
    return paretoLosses(all);
  };
  const csv = (date: string) => stringifyCsv([['設備', 'ライン', '負荷時間(分)', '停止(分)', '総生産数', '良品数', '時間稼働率', '性能稼働率', '良品率', 'OEE'], ...oee(date).machines.map((x: any) => [x.name, x.line, x.plannedMin, x.downtimeMin, x.total, x.good, x.availability ?? '', x.performance ?? '', x.quality ?? '', x.oee ?? ''])], { bom: true, guardFormulas: true });
  return { addMachine, addDowntime, setProduction, oee, pareto, csv };
}
