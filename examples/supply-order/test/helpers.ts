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
  const supplier = async (leadDays = 3, cutoffHour = 14) => (await op.post('/api/suppliers', { name: `仕入先${Math.random().toString(36).slice(2, 6)}`, leadDays, cutoffHour })).body.id as number;
  const item = async (supplierId: number, o: Record<string, unknown> = {}) => (await op.post('/api/items', { sku: 'WATER-2L', name: '天然水 2L', supplierId, lot: 6, ...o })).body;
  /** 直近 days 日分の販売を入れる(daily が足りなければ繰り返す)。asOf の前日まで。 */
  const feed = async (sku: string, daily: number[], lastDate = '2026-11-08') => {
    for (let k = 0; k < daily.length; k++) {
      const d = new Date(Date.parse(`${lastDate}T00:00:00Z`) - (daily.length - 1 - k) * 86_400_000).toISOString().slice(0, 10);
      const r = await op.put(`/api/items/${sku}/sales`, { date: d, qty: daily[k] });
      if (r.status !== 200) throw new Error(`sell ${r.status} ${JSON.stringify(r.body)}`);
    }
  };
  const extras = { supplier, item, feed };
  return { db, ...built, op, clock, ...extras };
}
