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
  // 賞味期限 180 日のお茶(1/3 ルールで残り 120 日以上)、期限なしの紙コップ。出荷先: 小売の物流センター(1/3 ルール)と業務用の卸
  db.exec(`INSERT INTO items (sku, name, shelf_life_days) VALUES ('TEA-500', '緑茶 500ml', 180), ('CUP-01', '紙コップ', NULL);
    INSERT INTO customers (id, name, three_rule) VALUES (1, '熊本 DC', 1), (2, '業務用卸', 0);`);
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 10 * 365 * 24 * 3600, now: () => t, log: () => {} });
  built.users.createWithRole('op@x.example.com', await hashPassword(PW), 'operator');
  const op = createTestClient(built.app);
  op.setToken((await op.post('/api/auth/login', { email: 'op@x.example.com', password: PW })).body.accessToken);
  const receive = async (lotNo: string, qty: number, expiresOn?: string, location = 'A-01-01', sku = 'TEA-500') => {
    const r = await op.post('/api/receipts', { sku, lotNo, location, qty, expiresOn });
    if (r.status !== 201) throw new Error(`receive ${r.status} ${JSON.stringify(r.body)}`);
    return r.body.lotId as string;
  };
  const order = async (customerId: number, lines: { sku: string; qty: number }[], shipOn = '2026-11-10') => (await op.post('/api/orders', { customerId, shipOn, lines })).body as { id: string; number: string };
  return { db, ...built, op, clock, receive, order };
}
