import type { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { buildAttempt, grade, validateQuestions, type Answers } from './lib/quizGrading';
import { band, isReliable, normalize } from './lib/scoreNorm';
import { defineMachine, TransitionError } from './lib/stateMachine';
import { stringifyCsv } from './lib/csv';

export class AppError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'AppError'; }
}
export type Actor = { userId: number; role: 'admin' | 'operator' };
type Row = Record<string, any>;
export type ScaledQuestion = { id: string; scale: string; kind: 'single'; points?: number; choices: string[]; answer: string };
type Status = 'invited' | 'started' | 'submitted';
const flow = defineMachine<Status, 'start' | 'submit', undefined>({
  initial: 'invited', final: ['submitted'],
  transitions: [{ from: 'invited', event: 'start', to: 'started' }, { from: 'started', event: 'submit', to: 'submitted' }],
});
const BANDS = [{ min: 65, label: '高い' }, { min: 55, label: 'やや高い' }, { min: 45, label: '標準' }, { min: 35, label: 'やや低い' }, { min: 0, label: '低い' }];
const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const write = <T>(a: Actor | null, fn: () => T): T => withActor(db, a ? `user:${a.userId}` : 'candidate', () => transaction(db, fn));
  const setting = (k: string) => Number((db.prepare('SELECT value FROM settings WHERE key = ?').get(k) as Row).value);
  const assessment = (id: string) => { const r = db.prepare('SELECT * FROM assessments WHERE id = ?').get(id) as Row | undefined; if (!r) throw new AppError('not_found', 'アセスメントが見つかりません'); return r; };
  const questionsOf = (r: Row) => JSON.parse(r.questions) as ScaledQuestion[];
  const byToken = (token: string) => { const r = db.prepare('SELECT * FROM attempts WHERE token_hash = ?').get(hashToken(token)) as Row | undefined; if (!r) throw new AppError('not_found', '受検の招待が見つかりません'); return r; };
  const move = (r: Row, e: 'start' | 'submit'): Status => {
    try { return flow.next(r.status, e); } catch (err) { if (err instanceof TransitionError) throw new AppError('conflict', `「${r.status}」の受検では、この操作はできません`); throw err; }
  };
  const view = (a: Row) => {
    const as = assessment(a.assessment_id);
    return { attemptId: a.id, status: a.status, deadline: a.deadline, questions: buildAttempt(questionsOf(as), { seed: a.id, shuffleChoices: true }) };
  };

  const create = (a: Actor, i: { title: string; timeLimitMin: number; questions: ScaledQuestion[] }) => write(a, () => {
    if (a.role !== 'admin') throw new AppError('forbidden', '管理者だけが作れます');
    const errs = validateQuestions(i.questions);
    if (errs.length) throw new AppError('invalid', '設問に誤りがあります', { errors: errs });
    const id = randomUUID();
    db.prepare('INSERT INTO assessments (id, title, time_limit_min, questions, created_at) VALUES (?, ?, ?, ?, ?)').run(id, i.title, i.timeLimitMin, JSON.stringify(i.questions), now().toISOString());
    return { id, scales: [...new Set(i.questions.map((q) => q.scale))] };
  });
  /** 招待。トークンはこの応答でだけ返し、保存するのはハッシュ。 */
  const invite = (a: Actor, assessmentId: string, candidateName: string) => write(a, () => {
    assessment(assessmentId);
    const token = randomBytes(24).toString('base64url');
    const id = randomUUID();
    db.prepare("INSERT INTO attempts (id, assessment_id, candidate_name, token_hash, status, created_at) VALUES (?, ?, ?, ?, 'invited', ?)").run(id, assessmentId, candidateName, hashToken(token), now().toISOString());
    return { attemptId: id, token };
  });
  /** 開始。制限時間はサーバーの時計で数える。2 回目以降は同じ問題・同じ締切を返す。 */
  const start = (token: string) => write(null, () => {
    const a = byToken(token);
    if (a.status === 'started') return view(a);
    const next = move(a, 'start');
    const as = assessment(a.assessment_id);
    const deadline = new Date(now().getTime() + as.time_limit_min * 60_000).toISOString();
    db.prepare('UPDATE attempts SET status = ?, started_at = ?, deadline = ? WHERE id = ?').run(next, now().toISOString(), deadline, a.id);
    return view(byToken(token));
  });
  const save = (token: string, answers: Answers) => write(null, () => {
    const a = byToken(token);
    if (a.status !== 'started') throw new AppError('conflict', '受検中ではありません');
    if (now().getTime() > Date.parse(a.deadline) + setting('grace_sec') * 1000) throw new AppError('conflict', '制限時間を過ぎました');
    const ids = new Set(questionsOf(assessment(a.assessment_id)).map((q) => q.id));
    const clean = Object.fromEntries(Object.entries(answers).filter(([k]) => ids.has(k)));
    db.prepare('UPDATE attempts SET answers = ? WHERE id = ?').run(JSON.stringify(clean), a.id);
    return { remainingSec: Math.max(0, Math.floor((Date.parse(a.deadline) - now().getTime()) / 1000)) };
  });
  /** 提出。尺度ごとの素点を採点する。制限時間(と猶予)を過ぎた提出も、保存済みの回答で採点して late を立てる。 */
  const submit = (token: string) => write(null, () => {
    const a = byToken(token);
    const next = move(a, 'submit');
    const qs = questionsOf(assessment(a.assessment_id));
    const answers = JSON.parse(a.answers) as Answers;
    const scores: Record<string, { earned: number; total: number }> = {};
    for (const scale of new Set(qs.map((q) => q.scale))) {
      const ids = qs.filter((q) => q.scale === scale).map((q) => q.id);
      const g = grade(qs, answers, { passPercent: 0, questionIds: ids });
      scores[scale] = { earned: g.earned, total: g.total };
    }
    const late = now().getTime() > Date.parse(a.deadline) + setting('grace_sec') * 1000 ? 1 : 0;
    db.prepare('UPDATE attempts SET status = ?, submitted_at = ?, late = ?, scores = ? WHERE id = ?').run(next, now().toISOString(), late, JSON.stringify(scores), a.id);
    return { status: next, late: late === 1 };
  });
  /** 結果。尺度ごとに、提出済みの受検者全体を母集団として偏差値・パーセンタイル・スタナイン・段階を出す。 */
  const report = (assessmentId: string) => {
    const as = assessment(assessmentId);
    const rows = (db.prepare("SELECT * FROM attempts WHERE assessment_id = ? AND status = 'submitted' ORDER BY submitted_at, id").all(assessmentId) as Row[]).map((r) => ({ id: r.id as string, name: r.candidate_name as string, late: r.late === 1, scores: JSON.parse(r.scores) as Record<string, { earned: number; total: number }> }));
    const minN = setting('min_norm');
    const scales = [...new Set(questionsOf(as).map((q) => q.scale))];
    const out: Record<string, { reliable: boolean; mean: number | null; sd: number | null; rows: Record<string, unknown>[] }> = {};
    for (const scale of scales) {
      if (!rows.length) { out[scale] = { reliable: false, mean: null, sd: null, rows: [] }; continue; }
      const name = (id: string) => rows.find((r) => r.id === id)!.name;
      // id は乱数の UUID なので、同点は受検者名順にそろえる
      const n = normalize(rows.map((r) => ({ id: r.id, score: r.scores[scale]!.earned })), { tieBreak: (p, q) => name(p.id).localeCompare(name(q.id), 'ja') });
      out[scale] = {
        reliable: isReliable(n.stats.n, minN), mean: n.stats.mean, sd: n.stats.sd,
        rows: n.rows.map((x) => ({ attemptId: x.id, name: rows.find((r) => r.id === x.id)!.name, earned: x.score, deviation: x.deviation, percentile: x.percentile, rank: x.rank, stanine: x.stanine, level: band(x.deviation, BANDS).label })),
      };
    }
    return { assessmentId, title: as.title, candidates: rows.length, minNorm: minN, scales: out };
  };
  const reportCsv = (assessmentId: string) => {
    const r = report(assessmentId);
    const lines: unknown[][] = [['尺度', '受検者', '素点', '偏差値', '順位', 'スタナイン', '段階', '参考値']];
    for (const [scale, s] of Object.entries(r.scales)) for (const x of s.rows) lines.push([scale, x.name, x.earned, x.deviation, x.rank, x.stanine, x.level, s.reliable ? '' : '母集団が少ない']);
    return stringifyCsv(lines, { bom: true, guardFormulas: true });
  };
  return { create, invite, start, save, submit, report, reportCsv };
}
