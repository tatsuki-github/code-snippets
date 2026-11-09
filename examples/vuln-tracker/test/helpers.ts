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
  const asset = async (criticality = 2, name = `web-${Math.random().toString(36).slice(2, 6)}`) => (await op.post('/api/assets', { name, owner: '基盤チーム', criticality })).body.id as number;
  const RCE = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'; // 9.8 critical
  const XSS = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N'; // 6.1 medium
  const scan = (assetId: number, items: { cve: string; vector: string; title?: string; foundOn?: string }[], fullScan = false) =>
    op.post(`/api/assets/${assetId}/scans`, { fullScan, items: items.map((i) => ({ title: 'テスト', ...i })) });
  const extras = { admin, asset, scan, RCE, XSS };
  return { db, ...built, op, clock, ...extras };
}
