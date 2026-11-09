import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { addDays, toJstDate } from './lib/jpHolidays';
import { ORDINARY, REBUILD, SPECIAL, tally, type Ballot, type Rule } from './lib/quorumVote';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
type Status = 'draft' | 'notified' | 'closed';
type Kind = 'ordinary' | 'special' | 'rebuild';
const RULES: Record<Kind, Rule> = { ordinary: ORDINARY, special: SPECIAL, rebuild: REBUILD };
const flow = defineMachine<Status, 'notify' | 'close', undefined>({
  initial: 'draft', final: ['closed'],
  transitions: [{ from: 'draft', event: 'notify', to: 'notified' }, { from: 'notified', event: 'close', to: 'closed' }],
});

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const today = () => toJstDate(now());
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const assembly = (id: string) => { const r = db.prepare('SELECT * FROM assemblies WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', '総会が見つかりません'); return r; };
  const move = (r: Row, e: 'notify' | 'close'): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の総会では、この操作はできません`); throw err; }
  };
  const agendaOf = (id: string) => db.prepare('SELECT * FROM agenda WHERE assembly_id = ? ORDER BY no').all(id) as Row[];

  const addMember = (a: Actor, i: { name: string; unit: string; votes: number }) => write(a, () => {
    try { return { id: Number(db.prepare('INSERT INTO members (name, unit, votes) VALUES (?, ?, ?)').run(i.name, i.unit, i.votes).lastInsertRowid) }; }
    catch (e) { if (String((e as Error).message).includes('UNIQUE')) throw new AppError('conflict', '同じ住戸の組合員がいます'); throw e; }
  });
  const create = (a: Actor, i: { title: string; heldOn: string }) => write(a, () => {
    const id = randomUUID();
    db.prepare("INSERT INTO assemblies (id, title, held_on, status) VALUES (?, ?, ?, 'draft')").run(id, i.title, i.heldOn);
    return { id };
  });
  const addAgenda = (a: Actor, id: string, i: { title: string; kind: Kind }) => write(a, () => {
    const r = assembly(id);
    if (r.status !== 'draft') throw new AppError('conflict', '招集通知のあとは議案を足せません');
    const no = agendaOf(id).length + 1;
    return { no, id: Number(db.prepare('INSERT INTO agenda (assembly_id, no, title, kind) VALUES (?, ?, ?, ?)').run(id, no, i.title, i.kind).lastInsertRowid) };
  });
  /** 招集通知。会日の notice_days 日前までに出す。この時点の組合員名簿と議決権を固定する。 */
  const notify = (a: Actor, id: string) => write(a, () => {
    const r = assembly(id);
    const next = move(r, 'notify');
    const days = Number((db.prepare("SELECT value FROM settings WHERE key = 'notice_days'").get() as Row).value);
    if (!agendaOf(id).length) throw new AppError('invalid', '議案がありません');
    if (addDays(today(), days) > r.held_on) throw new AppError('invalid', `招集通知は会日の ${days} 日前までに出してください`, { latest: addDays(r.held_on, -days) });
    db.prepare('INSERT INTO assembly_members (assembly_id, member_id, votes) SELECT ?, id, votes FROM members WHERE active = 1').run(id);
    db.prepare('UPDATE assemblies SET status = ?, notified_on = ? WHERE id = ?').run(next, today(), id);
    return { status: next, members: (db.prepare('SELECT COUNT(*) AS n FROM assembly_members WHERE assembly_id = ?').get(id) as Row).n };
  });
  /** 議決権の行使。書面・委任は会日まで、会場での出席は会日当日だけ。同じ組合員の再提出は上書き(1 人 1 票)。全議案に答える。 */
  const submit = (a: Actor, id: string, i: { memberId: number; how: 'attend' | 'proxy' | 'written'; votes: { no: number; vote: 'for' | 'against' | 'abstain' }[] }) => write(a, () => {
    const r = assembly(id);
    if (r.status !== 'notified') throw new AppError('conflict', '受付中の総会ではありません');
    if (i.how === 'attend' ? today() !== r.held_on : today() > r.held_on) throw new AppError('invalid', i.how === 'attend' ? '会場での出席は会日当日だけです' : '書面・委任状は会日までです');
    if (!db.prepare('SELECT 1 FROM assembly_members WHERE assembly_id = ? AND member_id = ?').get(id, i.memberId)) throw new AppError('invalid', '招集通知の時点の組合員ではありません');
    const agenda = agendaOf(id);
    const byNo = new Map(i.votes.map((x) => [x.no, x.vote]));
    if (byNo.size !== i.votes.length) throw new AppError('invalid', '同じ議案に 2 回答えています');
    if (agenda.some((g) => !byNo.has(g.no)) || i.votes.some((x) => !agenda.some((g) => g.no === x.no))) throw new AppError('invalid', '全ての議案に答えてください');
    db.prepare('DELETE FROM ballot_votes WHERE assembly_id = ? AND member_id = ?').run(id, i.memberId);
    db.prepare('INSERT INTO ballots (assembly_id, member_id, how, submitted_at) VALUES (?, ?, ?, ?) ON CONFLICT (assembly_id, member_id) DO UPDATE SET how = excluded.how, submitted_at = excluded.submitted_at').run(id, i.memberId, i.how, now().toISOString());
    for (const g of agenda) db.prepare('INSERT INTO ballot_votes (assembly_id, member_id, agenda_id, vote) VALUES (?, ?, ?, ?)').run(id, i.memberId, g.id, byNo.get(g.no)!);
    return { memberId: i.memberId, how: i.how };
  });
  const compute = (id: string) => {
    const members = (db.prepare('SELECT member_id, votes FROM assembly_members WHERE assembly_id = ? ORDER BY member_id').all(id) as Row[]).map((m) => ({ id: String(m.member_id), votes: m.votes }));
    return agendaOf(id).map((g) => {
      const ballots = (db.prepare('SELECT b.member_id, b.how, v.vote FROM ballots b JOIN ballot_votes v ON v.assembly_id = b.assembly_id AND v.member_id = b.member_id WHERE b.assembly_id = ? AND v.agenda_id = ? ORDER BY b.member_id').all(id, g.id) as Row[])
        .map((b): Ballot => ({ memberId: String(b.member_id), how: b.how, vote: b.vote }));
      return { no: g.no, title: g.title, kind: g.kind as Kind, ...tally(members, ballots, RULES[g.kind as Kind]) };
    });
  };
  /** 閉会。会日以降に締め、議案ごとの結果を保存する。 */
  const close = (a: Actor, id: string) => write(a, () => {
    const r = assembly(id);
    const next = move(r, 'close');
    if (today() < r.held_on) throw new AppError('invalid', '会日の前には閉会できません');
    const results = compute(id);
    for (const x of results) db.prepare('UPDATE agenda SET result = ? WHERE assembly_id = ? AND no = ?').run(JSON.stringify(x), id, x.no);
    db.prepare('UPDATE assemblies SET status = ?, closed_on = ? WHERE id = ?').run(next, today(), id);
    return { status: next, results: results.map((x) => ({ no: x.no, passed: x.passed })) };
  });
  const results = (id: string) => {
    const r = assembly(id);
    const stored = agendaOf(id).map((g) => (g.result ? JSON.parse(g.result) : null));
    return { id, title: r.title, heldOn: r.held_on, status: r.status, agenda: r.status === 'closed' ? stored : compute(id) };
  };
  const resultsCsv = (id: string) => {
    const rs = results(id).agenda as Row[];
    return stringifyCsv([['議案', '件名', '決議', '出席(人)', '賛成(人)', '反対(人)', '棄権(人)', '出席(議決権)', '賛成(議決権)', '結果'],
      ...rs.map((x) => [x.no, x.title, x.kind, x.members.present, x.members.for, x.members.against, x.members.abstain, x.votes.present, x.votes.for, x.passed ? '可決' : '否決'])], { bom: true, guardFormulas: true });
  };
  return { addMember, create, addAgenda, notify, submit, close, results, resultsCsv };
}
