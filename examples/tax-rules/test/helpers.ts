import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { seedParams } from '../src/db';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';

export async function world(o: { start?: string } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z'); // JST 2026-11-09
  const clock = { advance: (ms: number) => { t = new Date(t.getTime() + ms); }, set: (iso: string) => { t = new Date(iso); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  seedParams(db, t);
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, now: () => t, log: () => {} });
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const users: [string, 'admin' | 'accountant' | 'approver'][] = [['admin@x.example.com', 'admin'], ['acct@x.example.com', 'accountant'], ['ap1@x.example.com', 'approver'], ['ap2@x.example.com', 'approver']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const [admin, acct, ap1, ap2] = await Promise.all(users.map(([e]) => login(e)));
  const c = { admin: admin!, acct: acct!, ap1: ap1!, ap2: ap2! };
  const invoice = async (supplyDate: string, lines = [{ amount: 100_000, category: 'standard' }], tenant = 'acme') => {
    const r = await c.acct.post('/api/calc/invoice', { tenant, supplyDate, lines });
    if (r.status !== 201) throw new Error(`calc ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  };
  const propose = async (kind: string, validFrom: string, value: unknown, source = '○○法改正') => {
    const r = await c.acct.post('/api/proposals', { kind, validFrom, value, source });
    if (r.status !== 201) throw new Error(`propose ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.id as string;
  };
  const RATE12 = { standard: 12, reduced: 8, rounding: 'floor' };
  return { db, ...built, c, clock, invoice, propose, RATE12 };
}
export type World = Awaited<ReturnType<typeof world>>;
