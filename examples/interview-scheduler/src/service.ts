import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, isBusinessDay, toJstDate } from './lib/jpHolidays';
import { findSlots, subtractSpans, type Person, type Slot, type Span } from './lib/meetingSlots';
import { defineMachine, TransitionError } from './lib/stateMachine';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'proposed' | 'confirmed' | 'cancelled';
const flow = defineMachine<Status, 'confirm' | 'cancel', undefined>({
  initial: 'proposed', final: ['cancelled'],
  transitions: [{ from: 'proposed', event: 'confirm', to: 'confirmed' }, { from: ['proposed', 'confirmed'], event: 'cancel', to: 'cancelled' }],
});
const HOLD_MIN = 24 * 60;
const BUFFER_MIN = 15;
const WORK = { start: '09:00', end: '18:00' };
const MAX_DAYS = 14;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const interviewer = (id: number) => { const r = db.prepare('SELECT * FROM interviewers WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', `面接官が見つかりません: ${id}`); return r; };
  const candidate = (id: number) => { const r = db.prepare('SELECT * FROM candidates WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '候補者が見つかりません'); return r; };
  const move = (r: Row, e: 'confirm' | 'cancel'): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の面接では、この操作はできません`); throw err; }
  };
  const iso = (ms: number) => new Date(ms).toISOString();

  const addInterviewer = (a: Actor, name: string) => write(a, () => ({ id: Number(db.prepare('INSERT INTO interviewers (name) VALUES (?)').run(name).lastInsertRowid) }));
  const addBusy = (a: Actor, id: number, i: { start: string; end: string; note?: string }) => write(a, () => {
    interviewer(id);
    if (Date.parse(i.end) <= Date.parse(i.start)) throw new AppError('invalid', '終了が開始より後ではありません');
    db.prepare('INSERT INTO busy (interviewer_id, start_at, end_at, note) VALUES (?, ?, ?, ?)').run(id, iso(Date.parse(i.start)), iso(Date.parse(i.end)), i.note ?? null);
    return { ok: true };
  });
  const addCandidate = (a: Actor, i: { name: string; free: Span[] }) => write(a, () => {
    for (const s of i.free) if (Date.parse(s.end) <= Date.parse(s.start)) throw new AppError('invalid', '都合のよい時間帯の終了が開始より後ではありません');
    const id = Number(db.prepare('INSERT INTO candidates (name) VALUES (?)').run(i.name).lastInsertRowid);
    for (const s of i.free) db.prepare('INSERT INTO candidate_free (candidate_id, start_at, end_at) VALUES (?, ?, ?)').run(id, iso(Date.parse(s.start)), iso(Date.parse(s.end)));
    return { id };
  });

  /** 範囲の営業時間(平日・祝日を除く 9:00〜18:00、日本時間) */
  const businessSpans = (from: string, to: string): Span[] => {
    const out: Span[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) if (isBusinessDay(d)) out.push({ start: `${d}T${WORK.start}:00+09:00`, end: `${d}T${WORK.end}:00+09:00` });
    return out;
  };
  /** 面接官の予定: 登録した予定 + 確定済みの面接 + 有効な仮押さえ(期限が切れたものは数えない) */
  const busyOf = (interviewerId: number, ignoreInterview?: string): Span[] => {
    const own = (db.prepare('SELECT start_at AS start, end_at AS end FROM busy WHERE interviewer_id = ?').all(interviewerId) as Row[]) as Span[];
    const iv = (db.prepare(`SELECT i.start_at AS start, i.end_at AS end FROM interviews i JOIN interview_panel p ON p.interview_id = i.id
      WHERE p.interviewer_id = ? AND i.id IS NOT ? AND (i.status = 'confirmed' OR (i.status = 'proposed' AND i.hold_until > ?))`).all(interviewerId, ignoreInterview ?? null, now().toISOString()) as Row[]) as Span[];
    return [...own, ...iv];
  };
  const candidateBusy = (candidateId: number, ignoreInterview?: string): Span[] =>
    db.prepare(`SELECT start_at AS start, end_at AS end FROM interviews WHERE candidate_id = ? AND id IS NOT ? AND (status = 'confirmed' OR (status = 'proposed' AND hold_until > ?))`).all(candidateId, ignoreInterview ?? null, now().toISOString()) as Span[];

  /**
   * 候補枠の検索。面接官は全員が空いている枠(必須)、オプションの面接官は多く出られる枠を優先。候補者は回答した都合のよい時間帯の中だけ。
   * 面接の前後 15 分は余裕を見る。営業日(土日祝を除く)の 9:00〜18:00、今日から 14 日先まで。
   */
  const suggest = (q: { candidateId: number; interviewerIds: number[]; optionalIds?: number[]; durationMin: number; from?: string; to?: string; limit?: number }, ignore?: string): Slot[] => {
    candidate(q.candidateId);
    const from = q.from ?? today();
    const to = q.to ?? addDays(from, MAX_DAYS - 1);
    if (to < from || (Date.parse(to) - Date.parse(from)) / 86_400_000 >= MAX_DAYS) throw new AppError('invalid', `期間は ${MAX_DAYS} 日以内で指定してください`);
    const base = businessSpans(from, to);
    const people: Person[] = [
      ...q.interviewerIds.map((id) => { interviewer(id); return { id: `i${id}`, free: subtractSpans(base, busyOf(id, ignore)) }; }),
      ...(q.optionalIds ?? []).map((id) => { interviewer(id); return { id: `i${id}`, free: subtractSpans(base, busyOf(id, ignore)), optional: true }; }),
      { id: 'candidate', free: subtractSpans((db.prepare('SELECT start_at AS start, end_at AS end FROM candidate_free WHERE candidate_id = ?').all(q.candidateId) as Row[]) as Span[], candidateBusy(q.candidateId, ignore)) },
    ];
    return findSlots(people, { durationMin: q.durationMin, bufferMin: BUFFER_MIN, from: `${from}T00:00:00+09:00`, to: `${addDays(to, 1)}T00:00:00+09:00`, limit: q.limit ?? 10 })
      .filter((s) => Date.parse(s.start) >= now().getTime());
  };

  /** 仮押さえ。選んだ枠が今も空いているか確かめてから、24 時間だけ他の調整を止める。空いていなければ 409。 */
  const propose = (a: Actor, i: { candidateId: number; interviewerIds: number[]; start: string; durationMin: number }) => write(a, () => {
    if (new Set(i.interviewerIds).size !== i.interviewerIds.length) throw new AppError('invalid', '面接官が重複しています');
    const start = iso(Date.parse(i.start));
    const jstDay = toJstDate(new Date(start));
    const ok = suggest({ candidateId: i.candidateId, interviewerIds: i.interviewerIds, durationMin: i.durationMin, from: jstDay, to: jstDay, limit: 200 }).some((s) => s.start === start);
    if (!ok) throw new AppError('conflict', 'この枠は空いていません');
    const id = randomUUID();
    const end = iso(Date.parse(start) + i.durationMin * 60_000);
    db.prepare("INSERT INTO interviews (id, candidate_id, start_at, end_at, status, hold_until, created_at) VALUES (?, ?, ?, ?, 'proposed', ?, ?)").run(id, i.candidateId, start, end, iso(now().getTime() + HOLD_MIN * 60_000), now().toISOString());
    for (const iid of i.interviewerIds) db.prepare('INSERT INTO interview_panel (interview_id, interviewer_id) VALUES (?, ?)').run(id, iid);
    return get(id);
  });
  const get = (id: string) => {
    const r = db.prepare('SELECT * FROM interviews WHERE id = ?').get(id) as Row | undefined;
    if (!r) throw new AppError('not_found', '面接が見つかりません');
    const expired = r.status === 'proposed' && r.hold_until <= now().toISOString();
    return { id, candidateId: r.candidate_id, start: r.start_at, end: r.end_at, status: expired ? 'expired' : r.status, holdUntil: r.hold_until, interviewerIds: (db.prepare('SELECT interviewer_id AS id FROM interview_panel WHERE interview_id = ? ORDER BY interviewer_id').all(id) as Row[]).map((x) => x.id as number) };
  };
  /** 確定。仮押さえの期限内なら確定できる。期限が切れていたら、その間に埋まっていないか枠を確かめ直す。 */
  const confirm = (a: Actor, id: string) => write(a, () => {
    const cur = get(id);
    const r = db.prepare('SELECT * FROM interviews WHERE id = ?').get(id) as Row;
    const next = move(r, 'confirm');
    if (cur.status === 'expired') {
      const jstDay = toJstDate(new Date(r.start_at));
      const ok = suggest({ candidateId: r.candidate_id, interviewerIds: cur.interviewerIds, durationMin: Math.round((Date.parse(r.end_at) - Date.parse(r.start_at)) / 60_000), from: jstDay, to: jstDay, limit: 200 }, id).some((s) => s.start === r.start_at);
      if (!ok) throw new AppError('conflict', '仮押さえの期限が切れ、枠が空いていません');
    }
    db.prepare('UPDATE interviews SET status = ?, hold_until = NULL WHERE id = ?').run(next, id);
    return get(id);
  });
  const cancel = (a: Actor, id: string) => write(a, () => {
    const r = db.prepare('SELECT * FROM interviews WHERE id = ?').get(id) as Row | undefined;
    if (!r) throw new AppError('not_found', '面接が見つかりません');
    db.prepare('UPDATE interviews SET status = ? WHERE id = ?').run(move(r, 'cancel'), id);
    return get(id);
  });
  return { addInterviewer, addBusy, addCandidate, suggest, propose, get, confirm, cancel };
}
