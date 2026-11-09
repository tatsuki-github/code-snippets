import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { transaction, withActor } from './lib/sqliteDb';
import { issueNumber } from './lib/documentNumber';
import { addDays, addMonths, toJstDate } from './lib/jpHolidays';
import { buildAttempt, canAttempt, grade, validateQuestions, type Answers, type Question } from './lib/quizGrading';
import { stringifyCsv } from './lib/csv';

export class LmsError extends Error {
  constructor(public readonly code: 'not_found' | 'forbidden' | 'invalid' | 'conflict', message: string, public readonly details?: unknown) { super(message); this.name = 'LmsError'; }
}
export type Actor = { userId: number; role: 'admin' | 'manager' | 'learner' };
type Row = Record<string, any>;
export type CourseInput = { title: string; passPercent: number; pick?: number; timeLimitMin: number; maxAttempts: number; cooldownMin?: number; validMonths: number; renewWindowDays?: number; questions: Question[] };
/** 提出の締切を過ぎても、通信の遅れを見込んでこの秒数までは受け付ける。 */
const GRACE_SEC = 60;
const EXPIRING_DAYS = 30;

export function createService(db: DatabaseSync, o: { now?: () => Date } = {}) {
  const now = o.now ?? (() => new Date());
  const iso = () => now().toISOString();
  const today = () => toJstDate(now());
  const need = (a: Actor, ...roles: Actor['role'][]) => { if (a.role !== 'admin' && !roles.includes(a.role)) throw new LmsError('forbidden', 'この操作を行う権限がありません'); };
  const write = <T>(a: Actor, fn: () => T): T => withActor(db, `user:${a.userId}`, () => transaction(db, fn));
  const course = (id: string) => { const c = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as Row | undefined; if (!c) throw new LmsError('not_found', '講座が見つかりません'); return c; };
  const checkQuestions = (i: CourseInput) => {
    const errs = validateQuestions(i.questions);
    if (i.pick !== undefined && i.pick > i.questions.length) errs.push(`出題数(${i.pick})が設問数(${i.questions.length})を超えています`);
    if (errs.length) throw new LmsError('invalid', '設問の定義に誤りがあります', errs);
  };

  const createCourse = (a: Actor, i: CourseInput) => {
    need(a);
    checkQuestions(i);
    return write(a, () => {
      const id = randomUUID();
      db.prepare('INSERT INTO courses (id, title, pass_percent, pick, time_limit_min, max_attempts, cooldown_min, valid_months, renew_window_days, questions_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, i.title, i.passPercent, i.pick ?? null, i.timeLimitMin, i.maxAttempts, i.cooldownMin ?? 0, i.validMonths, i.renewWindowDays ?? 60, JSON.stringify(i.questions), iso());
      return { id, version: 1 };
    });
  };
  /** 設問の差し替え。版が上がるだけで、受験中・受験済みの記録(写した設問で採点)と発行済みの修了証には影響しない。 */
  const updateQuestions = (a: Actor, id: string, questions: Question[]) => {
    need(a);
    const c = course(id);
    checkQuestions({ ...toInput(c), questions });
    return write(a, () => {
      db.prepare('UPDATE courses SET questions_json = ?, version = version + 1 WHERE id = ?').run(JSON.stringify(questions), id);
      return { id, version: c.version + 1 };
    });
  };
  const toInput = (c: Row): CourseInput => ({ title: c.title, passPercent: c.pass_percent, pick: c.pick ?? undefined, timeLimitMin: c.time_limit_min, maxAttempts: c.max_attempts, validMonths: c.valid_months, questions: JSON.parse(c.questions_json) });

  const assign = (a: Actor, i: { courseId: string; userIds: number[]; dueOn: string }) => {
    need(a, 'manager');
    course(i.courseId);
    if (i.dueOn < today()) throw new LmsError('invalid', '期限が過去の日付です');
    return write(a, () => {
      for (const u of i.userIds) {
        if (!db.prepare('SELECT 1 FROM users WHERE id = ? AND deleted_at IS NULL').get(u)) throw new LmsError('invalid', `受講者が見つかりません: ${u}`);
        db.prepare('INSERT INTO assignments (user_id, course_id, due_on, assigned_by, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, course_id) DO UPDATE SET due_on = excluded.due_on, assigned_by = excluded.assigned_by')
          .run(u, i.courseId, i.dueOn, a.userId, iso());
      }
      return { assigned: i.userIds.length };
    });
  };

  const latestCert = (userId: number, courseId: string) => db.prepare('SELECT * FROM certificates WHERE user_id = ? AND course_id = ? ORDER BY issued_on DESC, number DESC LIMIT 1').get(userId, courseId) as Row | undefined;
  /** 受験回数は「最後の修了証の発行より後」の受験だけ数える(更新の受験で前回の回数を持ち越さない)。 */
  const historySince = (userId: number, courseId: string, since: string | null) =>
    (db.prepare('SELECT * FROM attempts WHERE user_id = ? AND course_id = ? AND (? IS NULL OR started_at > ?) ORDER BY started_at').all(userId, courseId, since, since) as Row[]);

  const start = (a: Actor, courseId: string) => {
    need(a, 'learner');
    return write(a, () => {
      const c = course(courseId);
      if (!db.prepare('SELECT 1 FROM assignments WHERE user_id = ? AND course_id = ?').get(a.userId, courseId)) throw new LmsError('forbidden', 'この講座は割り当てられていません');
      const cert = latestCert(a.userId, courseId);
      // 有効な修了証があり、更新の受付期間(有効期限の N 日前から)より前なら受験不要
      if (cert && today() < addDays(cert.expires_on, -c.renew_window_days)) throw new LmsError('conflict', `修了済みです(有効期限 ${cert.expires_on})。更新の受験は ${addDays(cert.expires_on, -c.renew_window_days)} から`);
      const since = cert ? (db.prepare('SELECT submitted_at FROM attempts WHERE id = ?').get(cert.attempt_id) as Row).submitted_at : null;
      const history = historySince(a.userId, courseId, since).map((h) => ({ startedAt: new Date(h.started_at), submittedAt: h.submitted_at ? new Date(h.submitted_at) : null, passed: h.passed === null ? null : !!h.passed }));
      const ok = canAttempt(history, { now: now(), maxAttempts: c.max_attempts, cooldownMin: c.cooldown_min });
      if (!ok.ok) {
        const msg = { passed: '合格済みです', in_progress: '受験中のテストがあります', max_attempts: `受験回数の上限(${c.max_attempts} 回)に達しました。担当者に連絡してください`, cooldown: `再受験は ${ok.nextAt?.toISOString()} 以降にできます` }[ok.reason];
        throw new LmsError('conflict', msg, { reason: ok.reason, nextAt: ok.nextAt?.toISOString() });
      }
      const id = randomUUID();
      const questions = JSON.parse(c.questions_json) as Question[];
      const paper = buildAttempt(questions, { seed: id, pick: c.pick ?? undefined });
      const deadline = new Date(now().getTime() + c.time_limit_min * 60_000).toISOString();
      db.prepare('INSERT INTO attempts (id, user_id, course_id, course_version, questions_json, paper_json, started_at, deadline_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, a.userId, courseId, c.version, c.questions_json, JSON.stringify(paper), iso(), deadline);
      return { attemptId: id, deadlineAt: deadline, questions: paper };
    });
  };
  /** 再読み込み用: 受験中の問題を同じ並びで返す(正解は含めない)。 */
  const getAttempt = (a: Actor, id: string) => {
    const t = db.prepare('SELECT * FROM attempts WHERE id = ?').get(id) as Row | undefined;
    if (!t || (t.user_id !== a.userId && a.role === 'learner')) throw new LmsError('not_found', '受験が見つかりません');
    return { attemptId: t.id, deadlineAt: t.deadline_at, submitted: !!t.submitted_at, questions: JSON.parse(t.paper_json) };
  };

  const submit = (a: Actor, id: string, answers: Answers) => {
    need(a, 'learner');
    return write(a, () => {
      const t = db.prepare('SELECT * FROM attempts WHERE id = ?').get(id) as Row | undefined;
      if (!t || t.user_id !== a.userId) throw new LmsError('not_found', '受験が見つかりません');
      if (t.submitted_at) throw new LmsError('conflict', '提出済みです');
      const c = course(t.course_id);
      const late = now().getTime() > Date.parse(t.deadline_at) + GRACE_SEC * 1000;
      // 採点は受験開始時に写した設問で行う(途中で講座の設問が差し替わっても影響しない)
      const qs = JSON.parse(t.questions_json) as Question[];
      const paperIds = (JSON.parse(t.paper_json) as { id: string }[]).map((p) => p.id);
      const r = grade(qs, answers, { passPercent: c.pass_percent, questionIds: paperIds });
      const passed = r.passed && !late;
      // 「受験中のときだけ」更新して、同時の二重提出で 2 回採点しない
      const upd = db.prepare('UPDATE attempts SET submitted_at = ?, answers_json = ?, earned = ?, total = ?, passed = ?, late = ? WHERE id = ? AND submitted_at IS NULL').run(iso(), JSON.stringify(answers), r.earned, r.total, passed ? 1 : 0, late ? 1 : 0, id);
      if (upd.changes === 0) throw new LmsError('conflict', '提出済みです');
      let certificate: { number: string; expiresOn: string } | null = null;
      if (passed) {
        const issued = today();
        // 更新の受験で、まだ有効な修了証があれば、その有効期限から延長する(早めに更新しても損をしない)
        const prev = latestCert(a.userId, t.course_id);
        const base = prev && prev.expires_on >= issued ? prev.expires_on : issued;
        const expiresOn = addMonths(base, c.valid_months);
        const { number } = issueNumber(db, { prefix: 'CERT', period: 'year', width: 5 }, now());
        db.prepare('INSERT INTO certificates (number, user_id, course_id, attempt_id, issued_on, expires_on) VALUES (?, ?, ?, ?, ?, ?)').run(number, a.userId, t.course_id, id, issued, expiresOn);
        certificate = { number, expiresOn };
      }
      return { earned: r.earned, total: r.total, percent: r.percent, passed, late, certificate, results: r.results.map((x) => ({ id: x.id, correct: x.correct })) };
    });
  };

  type Status = 'not_started' | 'in_progress' | 'failed' | 'completed' | 'expiring' | 'expired';
  const statusOf = (userId: number, courseId: string, dueOn: string) => {
    const cert = latestCert(userId, courseId);
    const d = today();
    let status: Status;
    if (cert) status = cert.expires_on < d ? 'expired' : cert.expires_on <= addDays(d, EXPIRING_DAYS) ? 'expiring' : 'completed';
    else {
      const last = db.prepare('SELECT submitted_at FROM attempts WHERE user_id = ? AND course_id = ? ORDER BY started_at DESC LIMIT 1').get(userId, courseId) as Row | undefined;
      status = !last ? 'not_started' : last.submitted_at ? 'failed' : 'in_progress';
    }
    // 期限超過: 修了証が無い(または失効した)まま期限を過ぎたもの
    const overdue = (status !== 'completed' && status !== 'expiring') && dueOn < d;
    return { status, overdue, dueOn, certificate: cert ? { number: cert.number, expiresOn: cert.expires_on } : null };
  };
  const myTraining = (a: Actor) => {
    need(a, 'learner');
    return (db.prepare('SELECT a.course_id, a.due_on, c.title FROM assignments a JOIN courses c ON c.id = a.course_id WHERE a.user_id = ? ORDER BY a.due_on').all(a.userId) as Row[])
      .map((r) => ({ courseId: r.course_id, title: r.title, ...statusOf(a.userId, r.course_id, r.due_on) }));
  };
  const LABEL: Record<Status, string> = { not_started: '未受講', in_progress: '受験中', failed: '不合格', completed: '修了', expiring: '期限間近', expired: '失効' };
  const complianceCsv = (a: Actor) => {
    need(a, 'manager');
    const rows = (db.prepare('SELECT a.user_id, a.course_id, a.due_on, u.email, c.title FROM assignments a JOIN users u ON u.id = a.user_id JOIN courses c ON c.id = a.course_id ORDER BY c.title, u.email').all() as Row[]).map((r) => {
      const s = statusOf(r.user_id, r.course_id, r.due_on);
      return [r.email, r.title, LABEL[s.status], s.overdue ? '超過' : '', r.due_on, s.certificate?.number ?? '', s.certificate?.expiresOn ?? ''];
    });
    return stringifyCsv([['メール', '講座', '状況', '期限超過', '受講期限', '修了証番号', '有効期限'], ...rows], { bom: true });
  };
  return { createCourse, updateQuestions, assign, start, getAttempt, submit, myTraining, complianceCsv };
}
