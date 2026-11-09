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
  const iv = async (name = '面接官') => (await op.post('/api/interviewers', { name })).body.id as number;
  const cand = async (free: { start: string; end: string }[], name = '候補者') => (await op.post('/api/candidates', { name, free })).body.id as number;
  const day = (d: string, a = '09:00', b = '18:00') => ({ start: `2026-11-${d}T${a}:00+09:00`, end: `2026-11-${d}T${b}:00+09:00` });
  const suggest = (q: string) => op.get(`/api/schedule/suggest?${q}`);
  const hhmm = (isoStr: string) => new Date(new Date(isoStr).getTime() + 9 * 3600_000).toISOString().slice(5, 16).replace('T', ' ');
  const extras = { iv, cand, day, suggest, hhmm };
  return { db, ...built, op, clock, ...extras };
}
