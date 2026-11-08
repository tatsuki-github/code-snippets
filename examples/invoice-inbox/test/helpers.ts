import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/lib/passwordHash';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';
import { EVENT_STORE_SQL } from '../src/lib/eventStore';
import type { Fields } from '../src/domain';
import type { Extractor } from '../src/service';

export const PW = 'correct horse battery';
export const OP_REG = 'T7000012050002';
export const pdf = (tag = Math.random().toString(36)) => new TextEncoder().encode(`%PDF-1.7\n% ${tag}\n1 0 obj<<>>endobj`);
/** 税抜 100,000 円(10%)の明細 1 行 = 税込 110,000 円。 */
export const goodFields = (o: Partial<Fields> = {}): Fields => ({ vendorName: '株式会社ヤマダ商事', registrationNo: OP_REG, invoiceNo: 'INV-1001', issueDate: '2026-11-01', dueDate: '2026-11-30', lines: [{ description: '保守費用', amount: 100_000, taxRate: 10 }], total: 110_000, ...o });

export async function world(o: { start?: string; rate?: { upload?: number } } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z');
  const clock = { get: () => t, set: (iso: string) => { t = new Date(iso); }, advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(readFileSync(join(import.meta.dirname, '../db/rbac_schema.sql'), 'utf8'));
  db.exec(EVENT_STORE_SQL);
  db.exec(readFileSync(join(import.meta.dirname, '../db/app_schema.sql'), 'utf8'));
  /** 偽の AI 読み取り。次の結果を差し替えられる(失敗・遅延・途中で他の操作が入る場合も再現)。 */
  const ai = { next: goodFields() as Fields | Error, calls: 0, during: undefined as undefined | (() => void) };
  const extract: Extractor = async () => { ai.calls++; ai.during?.(); if (ai.next instanceof Error) throw ai.next; return structuredClone(ai.next); };
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, extract, now: () => t, log: () => {}, rate: { global: 1_000_000, ...o.rate } });
  const client = () => createTestClient(built.app);
  const login = async (email: string): Promise<TestClient> => {
    const c = client();
    const r = await c.post('/api/auth/login', { email, password: PW });
    if (r.status !== 200) throw new Error(`login failed ${r.status}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const users: [string, 'admin' | 'accounting' | 'approver' | 'clerk'][] = [['admin@x.example.com', 'admin'], ['acct@x.example.com', 'accounting'], ['ap1@x.example.com', 'approver'], ['ap2@x.example.com', 'approver'], ['clerk@x.example.com', 'clerk'], ['clerk2@x.example.com', 'clerk']];
  for (const [email, role] of users) built.users.createWithRole(email, await hashPassword(PW), role);
  const [admin, acct, ap1, ap2, clerk, clerk2] = await Promise.all(users.map(([e]) => login(e)));
  const c = { admin: admin!, acct: acct!, ap1: ap1!, ap2: ap2!, clerk: clerk!, clerk2: clerk2! };
  const upload = (client: TestClient, bytes = pdf(), name = '請求書.pdf', key?: string) => client.request('POST', '/api/invoices', bytes, { 'content-type': 'application/pdf', 'x-file-name': encodeURIComponent(name), ...(key ? { 'idempotency-key': key } : {}) });
  const receive = async (client = c.clerk, bytes = pdf()) => { const r = await upload(client, bytes); if (r.status !== 201) throw new Error(`upload ${r.status} ${JSON.stringify(r.body)}`); return r.body.id as string; };
  /** 取り込み → 読み取り まで進める。 */
  const extracted = async (fields: Partial<Fields> = {}) => { ai.next = goodFields(fields); const id = await receive(); await c.clerk.post(`/api/invoices/${id}/extract`); return id; };
  /** 申請まで進める(clerk が申請者)。 */
  const submitted = async (fields: Partial<Fields> = {}) => { const id = await extracted(fields); const r = await c.clerk.post(`/api/invoices/${id}/submit`); if (r.status !== 200) throw new Error(`submit ${r.status} ${JSON.stringify(r.body)}`); return id; };
  const approved = async (fields: Partial<Fields> = {}) => { const id = await submitted(fields); await c.ap1.post(`/api/invoices/${id}/approve`); if (((await c.clerk.get(`/api/invoices/${id}`)).body.invoice.status) !== 'approved') await c.ap2.post(`/api/invoices/${id}/approve`); return id; };
  const userId = (email: string) => (db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  return { db, ...built, client, login, c, ai, upload, receive, extracted, submitted, approved, userId, clock };
}
export type World = Awaited<ReturnType<typeof world>>;
