import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
export const QUESTIONS = [
  { id: 'helmet', kind: 'single', choices: ['ヘルメット', '帽子', '素手'], answer: 'ヘルメット' },
  { id: 'ppe', kind: 'multiple', points: 2, choices: ['手袋', '保護眼鏡', 'サンダル', '耳栓'], answer: ['手袋', '保護眼鏡', '耳栓'] },
  { id: 'ky', kind: 'text', answer: ['KY活動', '危険予知'] },
  { id: 'forklift', kind: 'single', choices: ['3km/h', '10km/h', '30km/h'], answer: '10km/h' },
  { id: 'lock', kind: 'single', choices: ['電源を切って施錠', 'そのまま点検'], answer: '電源を切って施錠' },
];
export const RIGHT = { helmet: 'ヘルメット', ppe: ['手袋', '保護眼鏡', '耳栓'], ky: '危険予知', forklift: '10km/h', lock: '電源を切って施錠' };

export async function world(start = '2026-11-09T10:00:00') {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(s); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const users: [string, 'admin' | 'manager' | 'learner'][] = [['admin@x.example.com', 'admin'], ['mgr@x.example.com', 'manager'], ['l1@x.example.com', 'learner'], ['l2@x.example.com', 'learner']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const [admin, mgr, l1, l2] = await Promise.all(users.map(([e]) => login(e)));
  const c = { admin: admin!, mgr: mgr!, l1: l1!, l2: l2! };
  const userId = (email: string) => (db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  /** 講座を作り、受講者 2 名に割り当てる。 */
  const course = async (over: Record<string, unknown> = {}) => {
    const r = await c.admin.post('/api/courses', { title: '安全衛生教育', passPercent: 80, timeLimitMin: 30, maxAttempts: 3, cooldownMin: 60, validMonths: 12, questions: QUESTIONS, ...over });
    if (r.status !== 201) throw new Error(`course ${r.status} ${JSON.stringify(r.body)}`);
    const id = r.body.course.id as string;
    const a = await c.mgr.post('/api/assignments', { courseId: id, userIds: [userId('l1@x.example.com'), userId('l2@x.example.com')], dueOn: '2026-11-30' });
    if (a.status !== 201) throw new Error(`assign ${a.status} ${JSON.stringify(a.body)}`);
    return id;
  };
  /** 受験を開始して、answers で提出する。 */
  const take = async (who: TestClient, courseId: string, answers: Record<string, unknown> = RIGHT) => {
    const s = await who.post(`/api/courses/${courseId}/attempts`);
    if (s.status !== 201) return s;
    return who.post(`/api/attempts/${s.body.attemptId}/submit`, { answers });
  };
  return { db, ...built, c, clock, userId, course, take };
}
