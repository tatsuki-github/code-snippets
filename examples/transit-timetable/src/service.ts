import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { isHoliday, toJstDate } from './lib/jpHolidays';
import { formatServiceTime, lastDeparture, nextDepartures, parseServiceTime, type Trip } from './lib/timetable';
import { parseCsvObjects } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
const DAY_TYPES = ['weekday', 'saturday', 'holiday'];

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const stop = (id: string) => { const r = db.prepare('SELECT * FROM stops WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '停留所が見つかりません'); return r; };

  /** 運行日のダイヤの種類: 臨時ダイヤの上書き → 日曜・祝日は休日 → 土曜 → 平日 */
  const dayType = (date: string): string => {
    const ov = db.prepare('SELECT day_type FROM day_overrides WHERE date = ?').get(date) as Row | undefined;
    if (ov) return ov.day_type;
    const wd = new Date(`${date}T00:00:00Z`).getUTCDay();
    return wd === 0 || isHoliday(date) ? 'holiday' : wd === 6 ? 'saturday' : 'weekday';
  };
  const addStop = (a: Actor, i: { id: string; name: string }) => write(a, () => {
    if (db.prepare('SELECT 1 FROM stops WHERE id = ?').get(i.id)) throw new AppError('conflict', '同じ停留所 ID があります');
    db.prepare('INSERT INTO stops (id, name) VALUES (?, ?)').run(i.id, i.name);
    return { id: i.id };
  });
  const override = (a: Actor, i: { date: string; dayType: string; note?: string }) => write(a, () => {
    db.prepare('INSERT INTO day_overrides (date, day_type, note) VALUES (?, ?, ?) ON CONFLICT (date) DO UPDATE SET day_type = excluded.day_type, note = excluded.note').run(i.date, i.dayType, i.note ?? null);
    return { date: i.date, dayType: i.dayType };
  });

  /**
   * ダイヤの取り込み(CSV: trip_id,route,days,seq,stop_id,time)。days は weekday/saturday/holiday を / でつなぐ。
   * 時刻は 25:30 のように 24 時を超えてよい。便ごとに停車順で時刻が戻らないこと。誤りが 1 行でもあれば全体を取り込まない。
   */
  const importCsv = (a: Actor, csv: string) => write(a, () => {
    const rows = parseCsvObjects(csv);
    const errors: { line: number; message: string }[] = [];
    const trips = new Map<string, { route: string; days: string[]; stops: { seq: number; stopId: string; minutes: number; line: number }[] }>();
    rows.forEach((r, idx) => {
      const line = idx + 2;
      try {
        const days = (r.days ?? '').split('/').filter(Boolean);
        if (!r.trip_id || !r.route || days.length === 0 || days.some((d) => !DAY_TYPES.includes(d))) throw new Error('trip_id・route・days(weekday/saturday/holiday)が必要です');
        const seq = Number(r.seq);
        if (!Number.isInteger(seq) || seq < 1) throw new Error('seq が不正です');
        const minutes = parseServiceTime(r.time ?? '');
        if (!db.prepare('SELECT 1 FROM stops WHERE id = ?').get(r.stop_id)) throw new Error(`停留所が未登録です: ${r.stop_id}`);
        const t = trips.get(r.trip_id) ?? trips.set(r.trip_id, { route: r.route, days, stops: [] }).get(r.trip_id)!;
        if (t.route !== r.route || t.days.join('/') !== days.join('/')) throw new Error('同じ便の route/days が行によって違います');
        t.stops.push({ seq, stopId: r.stop_id, minutes, line });
      } catch (e) { errors.push({ line, message: (e as Error).message }); }
    });
    for (const [id, t] of trips) {
      const s = [...t.stops].sort((x, y) => x.seq - y.seq);
      for (let k = 1; k < s.length; k++) {
        if (s[k]!.seq === s[k - 1]!.seq) errors.push({ line: s[k]!.line, message: `便 ${id}: seq が重複しています` });
        else if (s[k]!.minutes < s[k - 1]!.minutes) errors.push({ line: s[k]!.line, message: `便 ${id}: 時刻が前の停車より戻っています(${formatServiceTime(s[k]!.minutes)} < ${formatServiceTime(s[k - 1]!.minutes)})` });
      }
      if (s.length < 2) errors.push({ line: s[0]?.line ?? 0, message: `便 ${id}: 停車が 2 つ以上必要です` });
      if (db.prepare('SELECT 1 FROM trips WHERE id = ?').get(id)) errors.push({ line: s[0]?.line ?? 0, message: `便 ${id} は取り込み済みです` });
    }
    if (errors.length) throw new AppError('invalid', '取り込めない行があります', { errors: errors.sort((p, q) => p.line - q.line) });
    for (const [id, t] of trips) {
      db.prepare('INSERT INTO trips (id, route, day_types, imported_at) VALUES (?, ?, ?, ?)').run(id, t.route, t.days.join(','), now().toISOString());
      for (const s of t.stops) db.prepare('INSERT INTO trip_stops (trip_id, seq, stop_id, minutes) VALUES (?, ?, ?, ?)').run(id, s.seq, s.stopId, s.minutes);
    }
    return { trips: trips.size };
  });

  /** 停留所からの発車(その停留所が終点の便は発車ではない)。行き先は便の最後の停留所。 */
  const departuresAt = (stopId: string): Trip[] => {
    stop(stopId);
    return (db.prepare(`SELECT t.id, t.route, t.day_types, ts.minutes, (SELECT s.name FROM trip_stops z JOIN stops s ON s.id = z.stop_id WHERE z.trip_id = t.id ORDER BY z.seq DESC LIMIT 1) AS dest
      FROM trip_stops ts JOIN trips t ON t.id = ts.trip_id WHERE ts.stop_id = ? AND ts.seq < (SELECT MAX(seq) FROM trip_stops WHERE trip_id = t.id)`).all(stopId) as Row[])
      .map((r) => ({ id: r.id, route: r.route, dest: r.dest, minutes: r.minutes, dayTypes: r.day_types.split(',') }));
  };
  const next = (stopId: string, at: { date: string; time: string }, count = 5, route?: string) => ({
    stop: stop(stopId).name, at,
    departures: nextDepartures(departuresAt(stopId), at, { dayType, count, ...(route ? { route } : {}) }).map((d) => ({ tripId: d.trip.id, route: d.trip.route, dest: d.trip.dest, date: d.date, time: d.time, serviceDate: d.serviceDate, waitMin: d.waitMin })),
  });
  /** 現在(日本時間)の次の発車 */
  const nextNow = (stopId: string, count?: number, route?: string) => { const j = new Date(now().getTime() + 9 * 3600_000).toISOString(); return next(stopId, { date: j.slice(0, 10), time: j.slice(11, 16) }, count, route); };
  const last = (stopId: string, serviceDate: string, route?: string) => {
    const d = lastDeparture(departuresAt(stopId), serviceDate, { dayType, ...(route ? { route } : {}) });
    return { stop: stop(stopId).name, serviceDate, dayType: dayType(serviceDate), last: d && { tripId: d.trip.id, route: d.trip.route, dest: d.trip.dest, date: d.date, time: d.time } };
  };
  return { addStop, override, importCsv, next, nextNow, last, today: () => toJstDate(now()) };
}
