import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { businessMinutesBetween, dueWithPauses, type Pause, type SlaCalendar } from './lib/slaClock';
import { defineMachine, TransitionError } from './lib/stateMachine';

export class DeskError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string) { super(message); this.name = 'DeskError'; }
}
export type Actor = { userId: number; role: 'admin' | 'manager' | 'agent' };
type Row = Record<string, any>;
/** 営業時間(日本時間)。祝日・土日は休み。年末年始は休業日として追加。 */
export const CALENDAR: SlaCalendar = { open: '09:30', close: '18:00', lunch: { from: '12:00', to: '13:00' }, days: { yearEnd: true } };

const flow = defineMachine<'open' | 'pending_customer' | 'resolved', 'await_customer' | 'customer_replied' | 'resolve' | 'reopen', undefined>({
  initial: 'open',
  transitions: [
    { from: 'open', event: 'await_customer', to: 'pending_customer' },
    { from: 'pending_customer', event: 'customer_replied', to: 'open' },
    { from: ['open', 'pending_customer'], event: 'resolve', to: 'resolved' },
    { from: 'resolved', event: 'reopen', to: 'open' },
  ],
});

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new DeskError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const row = (id: string) => { const t = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as Row | undefined; if (!t) throw new DeskError('not_found', '問い合わせが見つかりません'); return t; };
  const go = (t: Row, e: Parameters<typeof flow.next>[1]) => { try { return flow.next(t.status, e); } catch (err) { if (err instanceof TransitionError) throw new DeskError('conflict', `「${t.status}」の問い合わせでは、この操作はできません`); throw err; } };
  const pausesOf = (id: string): Pause[] => (db.prepare('SELECT from_at, to_at FROM ticket_pauses WHERE ticket_id = ? ORDER BY from_at').all(id) as Row[]).map((p) => ({ from: new Date(p.from_at), to: p.to_at ? new Date(p.to_at) : undefined }));

  /** 期限と状況。時計は「受付」から、返信待ちの間は止める。解決済みなら解決時刻で判定する。 */
  const sla = (t: Row) => {
    const start = new Date(t.created_at), pauses = pausesOf(t.id);
    const mk = (target: number, doneAt: string | null) => {
      const due = dueWithPauses(start, target, CALENDAR, pauses);   // 返信待ちで停止中なら null(期限が決まらない)
      const end = doneAt ? new Date(doneAt) : now();
      const used = businessMinutesBetween(start, end, CALENDAR, pauses);
      return { targetMin: target, dueAt: due?.toISOString() ?? null, usedMin: used, done: !!doneAt, breached: used > target, paused: due === null };
    };
    return { firstResponse: mk(t.first_response_min, t.first_response_at), resolution: mk(t.resolution_min, t.resolved_at) };
  };
  const view = (t: Row) => ({ id: t.id, number: t.number, subject: t.subject, priority: t.priority, status: t.status, assignee: t.assignee, createdAt: t.created_at, firstResponseAt: t.first_response_at, resolvedAt: t.resolved_at, sla: sla(t) });

  const create = (a: Actor, i: { subject: string; priority: string; body: string }) => {
    need(a, 'agent');
    return write(a, () => {
      const p = db.prepare('SELECT * FROM sla_policies WHERE priority = ?').get(i.priority) as Row | undefined;
      if (!p) throw new DeskError('invalid', '優先度が正しくありません');
      const id = randomUUID();
      const { number } = issueNumber(db, { prefix: 'T', period: 'month', width: 5 }, now());
      db.prepare("INSERT INTO tickets (id, number, subject, priority, status, assignee, created_by, created_at, first_response_min, resolution_min) VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?)").run(id, number, i.subject, i.priority, a.userId, a.userId, iso(), p.first_response_min, p.resolution_min);
      db.prepare("INSERT INTO ticket_messages (ticket_id, kind, body, author, created_at) VALUES (?, 'customer_reply', ?, NULL, ?)").run(id, i.body, iso());
      return view(row(id));
    });
  };
  /** 担当者の返信。初回なら初回応答の時刻を記録。awaitCustomer なら返信待ちにして時計を止める。社内メモは応答に数えない。 */
  const reply = (a: Actor, id: string, i: { body: string; internal?: boolean; awaitCustomer?: boolean }) => {
    need(a, 'agent');
    return write(a, () => {
      const t = row(id);
      if (t.status === 'resolved') throw new DeskError('conflict', '解決済みの問い合わせには返信できません(再開してください)');
      db.prepare('INSERT INTO ticket_messages (ticket_id, kind, body, author, created_at) VALUES (?, ?, ?, ?, ?)').run(id, i.internal ? 'internal_note' : 'agent_reply', i.body, a.userId, iso());
      if (i.internal) return view(row(id));
      if (!t.first_response_at) db.prepare('UPDATE tickets SET first_response_at = ? WHERE id = ?').run(iso(), id);
      if (i.awaitCustomer) {
        const next = go(t, 'await_customer');
        db.prepare('UPDATE tickets SET status = ? WHERE id = ?').run(next, id);
        db.prepare('INSERT INTO ticket_pauses (ticket_id, from_at) VALUES (?, ?)').run(id, iso());
      }
      return view(row(id));
    });
  };
  const customerReply = (a: Actor, id: string, body: string) => {
    need(a, 'agent');
    return write(a, () => {
      const t = row(id);
      db.prepare("INSERT INTO ticket_messages (ticket_id, kind, body, author, created_at) VALUES (?, 'customer_reply', ?, NULL, ?)").run(id, body, iso());
      if (t.status === 'pending_customer') {
        db.prepare('UPDATE tickets SET status = ? WHERE id = ?').run(go(t, 'customer_replied'), id);
        db.prepare('UPDATE ticket_pauses SET to_at = ? WHERE ticket_id = ? AND to_at IS NULL').run(iso(), id);
      } else if (t.status === 'resolved') throw new DeskError('conflict', '解決済みの問い合わせです。再開してください');
      return view(row(id));
    });
  };
  const resolve = (a: Actor, id: string) => {
    need(a, 'agent');
    return write(a, () => {
      const t = row(id);
      const next = go(t, 'resolve');
      db.prepare('UPDATE ticket_pauses SET to_at = ? WHERE ticket_id = ? AND to_at IS NULL').run(iso(), id);
      db.prepare('UPDATE tickets SET status = ?, resolved_at = ?, first_response_at = COALESCE(first_response_at, ?) WHERE id = ?').run(next, iso(), iso(), id);
      return view(row(id));
    });
  };
  /** 再開: 解決の記録を消して時計を再び進める(再開前の経過はそのまま数える)。 */
  const reopen = (a: Actor, id: string) => {
    need(a, 'agent');
    return write(a, () => {
      const t = row(id);
      db.prepare('UPDATE tickets SET status = ?, resolved_at = NULL WHERE id = ?').run(go(t, 'reopen'), id);
      return view(row(id));
    });
  };
  const reassign = (a: Actor, id: string, assignee: number) => {
    need(a, 'manager');
    return write(a, () => {
      row(id);
      if (!db.prepare('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL').get(assignee)) throw new DeskError('invalid', '担当者が見つかりません');
      db.prepare('UPDATE tickets SET assignee = ? WHERE id = ?').run(assignee, id);
      return view(row(id));
    });
  };
  const get = (a: Actor, id: string) => { need(a, 'agent', 'manager'); return view(row(id)); };
  /** 期限超過または withinMin 営業分以内に超過する、未完了の問い合わせ(エスカレーションの候補)。返信待ちで停止中のものは含めない。 */
  const atRisk = (a: Actor, withinMin: number) => {
    need(a, 'manager');
    const out: { number: string; kind: 'first_response' | 'resolution'; remainingMin: number; priority: string }[] = [];
    for (const t of db.prepare("SELECT * FROM tickets WHERE status <> 'resolved' ORDER BY created_at").all() as Row[]) {
      const s = sla(t);
      for (const [kind, x] of [['first_response', s.firstResponse], ['resolution', s.resolution]] as const) {
        if (x.done || x.paused) continue;
        const remaining = x.targetMin - x.usedMin;
        if (remaining <= withinMin) out.push({ number: t.number, kind, remainingMin: remaining, priority: t.priority });
      }
    }
    return out.sort((x, y) => x.remainingMin - y.remainingMin);
  };
  return { create, reply, customerReply, resolve, reopen, reassign, get, atRisk };
}
