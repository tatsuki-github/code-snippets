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
  const members = async (n: number) => { const ids: number[] = []; for (let i = 0; i < n; i++) ids.push((await op.post('/api/members', { name: `組合員${i + 1}`, unit: `${101 + i}`, votes: 1 })).body.id); return ids; };
  const draft = async (heldOn: string, kinds: ('ordinary' | 'special' | 'rebuild')[] = ['ordinary']) => {
    const id = (await op.post('/api/assemblies', { title: '第 1 回通常総会', heldOn })).body.id as string;
    for (const [i, kind] of kinds.entries()) await op.post(`/api/assemblies/${id}/agenda`, { title: `第 ${i + 1} 号議案`, kind });
    return id;
  };
  const ballot = (id: string, memberId: number, how: 'attend' | 'proxy' | 'written', ...votes: ('for' | 'against' | 'abstain')[]) =>
    op.post(`/api/assemblies/${id}/ballots`, { memberId, how, votes: votes.map((vote, i) => ({ no: i + 1, vote })) });
  const extras = { members, draft, ballot };
  return { db, ...built, op, clock, ...extras };
}
