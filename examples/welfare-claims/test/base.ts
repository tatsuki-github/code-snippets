import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
/** メモリ DB・固定の時計・ログイン済みのクライアントを持つテスト用の世界。案件ごとの便利関数は test/helpers.ts で足す。 */
export async function baseWorld(start = '2026-11-09T09:00:00', users: [email: string, role: string][] = [['op@x.example.com', 'staff']]) {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(s); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), piiKey: Buffer.alloc(32, 7).toString('base64'), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  const clients: Record<string, ReturnType<typeof createTestClient>> = {};
  for (const [email, role] of users) {
    built.users.createWithRole(email, await hashPassword(PW), role as never);
    const c = createTestClient(built.app);
    c.setToken((await c.post('/api/auth/login', { email, password: PW })).body.accessToken);
    clients[email] = c;
  }
  return { db, ...built, clock, clients, op: clients[users[0]![0]]! };
}
