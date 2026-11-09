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
  built.users.createWithRole('admin@x.example.com', await hashPassword(PW), 'admin');
  const admin = createTestClient(built.app);
  admin.setToken((await admin.post('/api/auth/login', { email: 'admin@x.example.com', password: PW })).body.accessToken);
  const full = (o: Record<string, unknown> = {}) => ({ name: '業務用ラップ', jan: '4901234567894', price: 1200, spec: '30cm×50m', description: '業務用のラップです', ...o });
  const publish = async (sku: string, publishAt: string, fields = full()) => {
    const p = (await op.post('/api/products', { sku, fields })).body;
    await op.post(`/api/products/${p.id}/versions/1/submit`);
    const r = await admin.post(`/api/products/${p.id}/versions/1/approve`, { publishAt });
    return { ...p, approve: r };
  };
  const extras = { admin, full, publish };
  return { db, ...built, op, clock, ...extras };
}
