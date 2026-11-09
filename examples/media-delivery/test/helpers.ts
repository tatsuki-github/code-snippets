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
  built.users.createWithRole('op@x.example.com', await hashPassword(PW), 'viewer');
  const op = createTestClient(built.app);
  op.setToken((await op.post('/api/auth/login', { email: 'op@x.example.com', password: PW })).body.accessToken);
  built.users.createWithRole('admin@x.example.com', await hashPassword(PW), 'admin');
  const admin = createTestClient(built.app);
  admin.setToken((await admin.post('/api/auth/login', { email: 'admin@x.example.com', password: PW })).body.accessToken);
  const viewer2 = async () => { built.users.createWithRole('v2@x.example.com', await hashPassword(PW), 'viewer'); const c = createTestClient(built.app); c.setToken((await c.post('/api/auth/login', { email: 'v2@x.example.com', password: PW })).body.accessToken); return c; };
  const content = async (o: Record<string, unknown> = {}) => (await admin.post('/api/contents', { title: '映画 A', kind: 'video', plans: ['premium'], priceYen: 2000, rentalPriceYen: 500, ...o })).body.id as string;
  const play = (c: ReturnType<typeof createTestClient>, contentId: string, device = 'tv', session = `s-${device}`) => c.post(`/api/contents/${contentId}/play`, { deviceId: device, sessionId: session });
  const extras = { admin, viewer2, content, play };
  return { db, ...built, op, clock, ...extras };
}
