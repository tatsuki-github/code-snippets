import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';

export const PW = 'correct horse battery';
export const jst = (s: string) => new Date(`${s}+09:00`);
export async function world(start = '2026-11-02T10:00:00') {
  let t = jst(start);
  const clock = { set: (s: string) => { t = jst(`${s}${s.length === 10 ? 'T10:00:00' : ''}`); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  // 管理会社 2 社(手数料 5%・振込手数料 440 円 / 手数料 8%・振込手数料なし)、駐車場と区画
  db.exec(`INSERT INTO companies (id, name, fee_bps, transfer_fee) VALUES (1, '熊本中央管理', 500, 440), (2, '南不動産', 800, 0);
    INSERT INTO lots (id, company_id, name) VALUES (1, 1, '水前寺第1'), (2, 2, '南熊本');
    INSERT INTO spaces (id, lot_id, label, monthly_rent, unusable) VALUES (1, 1, 'A-01', 16500, 0), (2, 1, 'A-02', 16500, 0), (3, 1, 'A-03', 15000, 1), (4, 2, 'B-01', 9900, 0);`);
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  const users: [string, 'admin' | 'staff'][] = [['admin@x.example.com', 'admin'], ['staff@x.example.com', 'staff']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const login = async (email: string): Promise<TestClient> => {
    const c = createTestClient(built.app);
    const r = await c.post('/api/auth/login', { email, password: PW });
    c.setToken(r.body.accessToken);
    return c;
  };
  const staff = await login('staff@x.example.com');
  /** 申込 → 契約開始。 */
  const contract = async (spaceId: number, startOn: string, customerName = '山田太郎') => {
    const r = await staff.post('/api/contracts', { spaceId, customerName, startOn });
    if (r.status !== 201) throw new Error(`apply ${r.status} ${JSON.stringify(r.body)}`);
    const a = await staff.post(`/api/contracts/${r.body.contract.id}/activate`);
    return a.body as { contract: { id: string; number: string }; charges: { id: number; month: string; amount: number; kind: string; status: string }[] };
  };
  const payAll = async (id: string) => {
    for (const ch of (await staff.get(`/api/contracts/${id}`)).body.charges) if (ch.status === 'unpaid') await staff.post(`/api/charges/${ch.id}/paid`);
  };
  return { db, ...built, staff, clock, contract, payAll };
}
