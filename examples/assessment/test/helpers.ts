import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
export async function world(start = '2026-11-09T09:00:00') {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(s); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  built.users.createWithRole('op@x.example.com', await hashPassword(PW), 'operator');
  const op = createTestClient(built.app);
  op.setToken((await op.post('/api/auth/login', { email: 'op@x.example.com', password: PW })).body.accessToken);
  built.users.createWithRole('admin@x.example.com', await hashPassword(PW), 'admin');
  const admin = createTestClient(built.app);
  admin.setToken((await admin.post('/api/auth/login', { email: 'admin@x.example.com', password: PW })).body.accessToken);
  const anon = createTestClient(built.app);
  // 論理 3 問・計算 3 問(すべて 1 点)
  const questions = [...['L1', 'L2', 'L3'].map((id) => ({ id, scale: 'logic', kind: 'single', choices: ['a', 'b', 'c'], answer: 'a' })), ...['N1', 'N2', 'N3'].map((id) => ({ id, scale: 'numeric', kind: 'single', choices: ['x', 'y', 'z'], answer: 'x' }))];
  const create = async (timeLimitMin = 30) => (await admin.post('/api/assessments', { title: '適性検査', timeLimitMin, questions })).body.id as string;
  const invite = async (assessmentId: string, name = '受検者') => (await op.post(`/api/assessments/${assessmentId}/invitations`, { candidateName: name })).body as { attemptId: string; token: string };
  /** 受検して提出まで。right = 正解にする問題の ID */
  const sit = async (assessmentId: string, name: string, right: string[]) => {
    const inv = await invite(assessmentId, name);
    await anon.post(`/api/take/${inv.token}/start`);
    const answers: Record<string, string> = {};
    for (const q of questions) answers[q.id] = right.includes(q.id) ? q.answer : q.choices[1]!;
    await anon.put(`/api/take/${inv.token}/answers`, { answers });
    return { ...inv, submit: () => anon.post(`/api/take/${inv.token}/submit`) };
  };
  const extras = { admin, anon, questions, create, invite, sit };
  return { db, ...built, op, clock, ...extras };
}
