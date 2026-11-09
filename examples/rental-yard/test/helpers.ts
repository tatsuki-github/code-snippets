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
  const item = async (o: Record<string, unknown> = {}) => (await op.post('/api/items', { code: 'SCAF-1', name: '単管パイプ', stock: 100, dailyRate: 1000, weekRate: 5000, monthRate: 18000, replacement: 3000, ...o })).body.code as string;
  const customer = async () => (await op.post('/api/customers', { name: '山田建設' })).body.id as number;
  const lend = async (customerId: number, lines: { code: string; qty: number }[], outOn = '2026-11-02', plannedReturnOn = '2026-11-14') => op.post('/api/rentals', { customerId, outOn, plannedReturnOn, lines });
  const extras = { item, customer, lend };
  return { db, ...built, op, clock, ...extras };
}
