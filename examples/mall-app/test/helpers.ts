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
  db.exec("INSERT INTO tenants (id, name, cinema) VALUES (1, '雑貨店', 0), (2, '書店', 0), (3, 'シネマ', 1)");
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  for (const [email, role] of [['admin@x.example.com', 'admin'], ['staff@x.example.com', 'staff']] as const) built.users.createWithRole(email, await hashPassword(PW), role);
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    c.setToken(r.body.accessToken);
    return c;
  };
  /** 会員はアプリから自分で登録する。 */
  const member = async (email: string) => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/register', { email, password: PW });
    if (r.status !== 201) throw new Error(`register ${r.status} ${JSON.stringify(r.body)}`);
    return { c: await login(email), id: Number(r.body.user.id) };
  };
  const admin = await login('admin@x.example.com'), staff = await login('staff@x.example.com');
  const receipt = (memberId: number, tenantId: number, receiptNo: string, amount: number, at: string) => staff.post('/api/receipts', { memberId, tenantId, receiptNo, amount, purchasedAt: `${at}+09:00` });
  let n = 0;
  const exit = (ticketNo: string, key = `k-${++n}`) => staff.post(`/api/parking/${ticketNo}/exit`, undefined, { 'idempotency-key': key });
  return { db, ...built, admin, staff, member, receipt, exit, clock };
}
