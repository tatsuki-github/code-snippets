import type { DatabaseSync } from 'node:sqlite';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, isHoliday, toJstDate } from './lib/jpHolidays';
import { expand, type Rule } from './lib/recurrence';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'member' };
type Row = Record<string, any>;
export const OPEN = '08:00'; export const CLOSE = '21:00';
export const MAX_HOURS = 4; export const HORIZON_DAYS = 90; export const GRACE_MIN = 10;
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
/** ビルが閉まっている日: 土日と祝日 */
export const closed = (d: string) => dow(d) === 0 || dow(d) === 6 || isHoliday(d);
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export type RuleIn = Omit<Rule, 'monthEnd' | 'exdates'>;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const nowTime = () => new Date(now().getTime() + 9 * 3600_000).toISOString().slice(11, 16);
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const adminOnly = (a: Actor) => { if (a.role !== 'admin') throw new AppError('forbidden', '管理者のみの操作です'); };
  const room = (id: number) => { const r = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '会議室が見つかりません'); return r; };
  const range = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof RangeError) throw new AppError('invalid', e.message); throw e; } };

  const checkTimes = (start: string, end: string) => {
    for (const t of [start, end]) if (mins(t) % 15 !== 0) throw new AppError('invalid', '時刻は 15 分単位です');
    if (end <= start) throw new AppError('invalid', '終了は開始より後にしてください');
    if (start < OPEN || end > CLOSE) throw new AppError('invalid', `利用できるのは ${OPEN}〜${CLOSE} です`);
    if (mins(end) - mins(start) > MAX_HOURS * 60) throw new AppError('invalid', `1 回の予約は ${MAX_HOURS} 時間までです`);
  };
  const checkDate = (d: string) => {
    if (d < today()) throw new AppError('invalid', '過去の日は予約できません');
    if (d > addDays(today(), HORIZON_DAYS)) throw new AppError('invalid', `予約できるのは ${HORIZON_DAYS} 日先までです`);
    if (closed(d)) throw new AppError('invalid', 'ビルの休館日(土日・祝日)です');
  };
  /** 同じ会議室・同じ日に、時間が重なる有効な予約(取消・解放を除く)。終了と開始がちょうど同じ時刻なら重ならない */
  const overlapping = (roomId: number, date: string, start: string, end: string) =>
    db.prepare("SELECT id, start_time AS start, end_time AS end, title FROM reservations WHERE room_id = ? AND date = ? AND status IN ('booked', 'checked_in') AND start_time < ? AND end_time > ?").all(roomId, date, end, start) as Row[];
  const insert = (a: Actor, i: { roomId: number; date: string; start: string; end: string; title: string; seriesId?: number }) =>
    Number(db.prepare('INSERT INTO reservations (room_id, date, start_time, end_time, title, organizer_id, series_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(i.roomId, i.date, i.start, i.end, i.title, a.userId, i.seriesId ?? null, now().toISOString()).lastInsertRowid);

  const addRoom = (a: Actor, i: { name: string; floor: number; capacity: number }) => write(a, () => {
    adminOnly(a);
    try { return { id: Number(db.prepare('INSERT INTO rooms (name, floor, capacity) VALUES (?, ?, ?)').run(i.name, i.floor, i.capacity).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ名前の会議室があります'); throw e; }
  });
  const book = (a: Actor, i: { roomId: number; date: string; start: string; end: string; title: string }) => write(a, () => {
    if (!room(i.roomId).active) throw new AppError('conflict', '利用停止中の会議室です');
    checkTimes(i.start, i.end); checkDate(i.date);
    const hit = overlapping(i.roomId, i.date, i.start, i.end);
    if (hit.length) throw new AppError('conflict', '時間が重なる予約があります', { conflicts: hit });
    return { id: insert(a, i) };
  });

  /** 定例の予約を作る。期間は予約できる範囲(90 日先)まで。休館日は飛ばす。重なる日があれば onConflict=fail で全体を取り消し、skip なら重なる日だけ除く */
  const bookSeries = (a: Actor, i: { roomId: number; title: string; start: string; end: string; rule: RuleIn; onConflict?: 'fail' | 'skip' }) => write(a, () => {
    if (!room(i.roomId).active) throw new AppError('conflict', '利用停止中の会議室です');
    checkTimes(i.start, i.end); checkDate(i.rule.start);
    const id = Number(db.prepare('INSERT INTO series (room_id, organizer_id, title, start_time, end_time, rule_json) VALUES (?, ?, ?, ?, ?, ?)').run(i.roomId, a.userId, i.title, i.start, i.end, JSON.stringify(i.rule)).lastInsertRowid);
    const r = materialize(a, id);
    if (r.created.length === 0 && r.conflicts.length === 0) throw new AppError('invalid', '予約できる日がありません');
    if (r.conflicts.length && (i.onConflict ?? 'fail') === 'fail') throw new AppError('conflict', '時間が重なる日があります', { conflicts: r.conflicts });
    return { id, created: r.created.length, skipped: r.conflicts };
  });
  /** 定例を、いまから予約できる範囲まで予約にする(すでにある日はそのまま)。休館日は飛ばす */
  const materialize = (a: Actor, seriesId: number) => {
    const s = db.prepare('SELECT * FROM series WHERE id = ?').get(seriesId) as Row;
    const rule = JSON.parse(s.rule_json) as Rule;
    const from = rule.start > today() ? rule.start : today();
    const dates = range(() => expand(rule, { from, to: addDays(today(), HORIZON_DAYS), isOff: closed, onOff: 'skip' }));
    const created: string[] = []; const conflicts: { date: string; with: string }[] = [];
    for (const date of dates) {
      if (db.prepare('SELECT 1 FROM reservations WHERE series_id = ? AND date = ?').get(seriesId, date)) continue; // 取り消した回も含めて作り直さない
      const hit = overlapping(s.room_id, date, s.start_time, s.end_time);
      if (hit.length) { conflicts.push({ date, with: hit[0]!.title }); continue; }
      insert({ userId: s.organizer_id, role: 'member' }, { roomId: s.room_id, date, start: s.start_time, end: s.end_time, title: s.title, seriesId });
      created.push(date);
    }
    void a;
    return { created, conflicts };
  };
  /** 毎日のバッチ(管理者): 日付が進んで予約できる範囲が延びた分を、有効な定例に追加する */
  const extendSeries = (a: Actor) => write(a, () => {
    adminOnly(a);
    const out: { seriesId: number; created: number; conflicts: number }[] = [];
    for (const s of db.prepare("SELECT id FROM series WHERE status = 'active' ORDER BY id").all() as Row[]) { const r = materialize(a, s.id); out.push({ seriesId: s.id, created: r.created.length, conflicts: r.conflicts.length }); }
    return { date: today(), series: out };
  });

  const reservation = (id: number) => { const r = db.prepare('SELECT * FROM reservations WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '予約が見つかりません'); return r; };
  const own = (a: Actor, userId: number) => { if (a.role !== 'admin' && a.userId !== userId) throw new AppError('forbidden', '他の人の予約は変更できません'); };
  const cancel = (a: Actor, id: number) => write(a, () => {
    const r = reservation(id); own(a, r.organizer_id);
    if (!['booked', 'checked_in'].includes(r.status)) throw new AppError('conflict', `${r.status} の予約は取り消せません`);
    if (r.date < today() || (r.date === today() && r.end_time <= nowTime())) throw new AppError('conflict', '終了した予約は取り消せません');
    db.prepare("UPDATE reservations SET status = 'cancelled' WHERE id = ?").run(id);
    return { id, status: 'cancelled' };
  });
  /** 定例を止める: 今日以降の予約を取り消し、以後は作らない */
  const cancelSeries = (a: Actor, seriesId: number) => write(a, () => {
    const s = db.prepare('SELECT * FROM series WHERE id = ?').get(seriesId) as Row | undefined;
    if (!s) throw new AppError('not_found', '定例が見つかりません');
    own(a, s.organizer_id);
    if (s.status !== 'active') throw new AppError('conflict', 'すでに止めています');
    db.prepare("UPDATE series SET status = 'cancelled' WHERE id = ?").run(seriesId);
    const n = db.prepare("UPDATE reservations SET status = 'cancelled' WHERE series_id = ? AND status = 'booked' AND (date > ? OR (date = ? AND start_time > ?))").run(seriesId, today(), today(), nowTime()).changes;
    return { id: seriesId, cancelled: Number(n) };
  });
  /** チェックイン: 開始の 10 分前から 10 分後まで */
  const checkIn = (a: Actor, id: number) => write(a, () => {
    const r = reservation(id); own(a, r.organizer_id);
    if (r.status !== 'booked') throw new AppError('conflict', `${r.status} の予約はチェックインできません`);
    if (r.date !== today()) throw new AppError('invalid', '予約の日ではありません');
    const t = mins(nowTime()); const s = mins(r.start_time);
    if (t < s - GRACE_MIN) throw new AppError('invalid', `チェックインは開始の ${GRACE_MIN} 分前からです`);
    if (t > s + GRACE_MIN) throw new AppError('conflict', '開始から 10 分を過ぎたため解放されています');
    db.prepare("UPDATE reservations SET status = 'checked_in' WHERE id = ?").run(id);
    return { id, status: 'checked_in' };
  });
  /** 来ない予約の解放(管理者・数分ごとのバッチ): 開始から 10 分を過ぎてもチェックインがない予約を解放して、他の人が使えるようにする */
  const releaseNoShows = (a: Actor) => write(a, () => {
    adminOnly(a);
    const cutoff = hhmm(Math.max(0, mins(nowTime()) - GRACE_MIN));
    const rows = db.prepare("SELECT id FROM reservations WHERE status = 'booked' AND (date < ? OR (date = ? AND start_time < ?))").all(today(), today(), cutoff) as Row[];
    for (const r of rows) db.prepare("UPDATE reservations SET status = 'released' WHERE id = ?").run(r.id);
    return { released: rows.length };
  });

  /** その日の空き時間(開館時間内。予約のない区間) */
  const availability = (roomId: number, date: string) => {
    room(roomId);
    if (closed(date)) return { date, free: [] };
    const busy = (db.prepare("SELECT start_time AS s, end_time AS e FROM reservations WHERE room_id = ? AND date = ? AND status IN ('booked', 'checked_in') ORDER BY start_time").all(roomId, date) as Row[]);
    const free: { start: string; end: string }[] = []; let cur = OPEN;
    for (const b of busy) { if (b.s > cur) free.push({ start: cur, end: b.s }); if (b.e > cur) cur = b.e; }
    if (cur < CLOSE) free.push({ start: cur, end: CLOSE });
    return { date, free };
  };
  const list = (roomId: number, from: string, to: string) => db.prepare("SELECT id, date, start_time AS start, end_time AS end, title, status, series_id AS seriesId FROM reservations WHERE room_id = ? AND date >= ? AND date <= ? AND status != 'cancelled' ORDER BY date, start_time").all(roomId, from, to);
  return { addRoom, book, bookSeries, extendSeries, cancel, cancelSeries, checkIn, releaseNoShows, availability, list };
}
