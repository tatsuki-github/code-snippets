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
  /** n 問のスイート。問題 q0..q(n-1) は「回答に OK を含み、NG を含まない」 */
  const suite = async (n = 10, o: Record<string, unknown> = {}) => (await op.post('/api/suites', { name: `s-${Math.random().toString(36).slice(2, 7)}`, cases: Array.from({ length: n }, (_, i) => ({ id: `q${i}`, prompt: `質問 ${i}`, checks: [{ type: 'contains', value: 'OK' }, { type: 'notContains', value: 'NG' }] })), ...o })).body.id as string;
  /** 出力が合格する問題の番号の集合を渡す(各問 1 回の出力) */
  const outputs = (n: number, pass: (i: number) => boolean) => Array.from({ length: n }, (_, i) => ({ caseId: `q${i}`, outputs: [pass(i) ? 'OK です' : 'NG です'] }));
  const record = (suiteId: string, label: string, samples: unknown[]) => op.post(`/api/suites/${suiteId}/runs`, { label, samples });
  const extras = { admin, suite, outputs, record };
  return { db, ...built, op, clock, ...extras };
}
