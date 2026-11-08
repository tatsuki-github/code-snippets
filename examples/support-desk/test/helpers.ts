import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
export async function world(start = '2026-11-09T10:00:00') {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(s); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, now: () => t, log: () => {} });
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const users: [string, 'admin' | 'manager' | 'agent'][] = [['admin@x.example.com', 'admin'], ['mgr@x.example.com', 'manager'], ['a1@x.example.com', 'agent'], ['a2@x.example.com', 'agent']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const [admin, mgr, a1, a2] = await Promise.all(users.map(([e]) => login(e)));
  const c = { admin: admin!, mgr: mgr!, a1: a1!, a2: a2! };
  const ticket = async (priority = 'normal', subject = 'ログインできません') => {
    const r = await c.a1.post('/api/tickets', { subject, priority, body: '助けてください' });
    if (r.status !== 201) throw new Error(`create ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.ticket as { id: string; number: string; sla: any };
  };
  const userId = (email: string) => (db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  return { db, ...built, c, clock, ticket, userId };
}
