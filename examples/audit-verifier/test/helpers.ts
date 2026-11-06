import { expect } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../src/app';
import { openDb } from '../src/db';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';
import { hashPassword } from '../src/lib/passwordHash';
import { loanExistence } from '../src/rules/loanExistence';
import type { RawCase, LenderMaster, ProcedureSets } from '../src/normalize';
import type { Role } from '../src/repos';

export const SECRET = 'test-secret-test-secret-test-secret-1234';
export const SIGNING = 'signing-key-signing-key-signing-key-5678';
export const PW = 'correct-horse-battery';
export const clock = { now: new Date('2030-04-10T03:00:00Z') };

export const MASTER: LenderMaster = {
  version: 'master-2030-03',
  entries: [
    { masterId: 'M-001', names: ['株式会社第一銀行'] },
    { masterId: 'M-002', names: ['第二信用金庫'] },
    { masterId: 'M-003', names: ['ABC商事'] },
    { masterId: 'M-004', names: ['（株）ＡＢＣ商事'] }, // 正規化すると M-003 と同じ形になる（曖昧）
  ],
};
export const PROCEDURES: ProcedureSets = {
  version: 'procedures-2030',
  sets: { A: { approved: true, requiredKinds: ['bank_confirmation', 'contract'] }, B: { approved: false, requiredKinds: ['bank_confirmation'] } },
};

/** 人が作った表記ゆれのある取込データ（和暦・カンマ・円・全角・(株)）。正規化後は fixtures.goodCase と同じ内容になる。 */
export const rawCase = (): RawCase => ({
  caseId: 'ignored',
  periodStart: '令和11年4月1日', // 2029-04-01
  periodEnd: '令和12年3月31日',
  materialityClass: 'A',
  glTotal: '150,000,000円',
  lenders: [
    {
      id: 'L1', name: '(株)第一銀行', balance: '１００，０００，０００', kind: '長期借入金', repaid: 'いいえ', relatedParty: 'いいえ', contractFrom: '2025/4/1', contractTo: '2035-03-31',
      evidences: [{ refId: 'EV-1', kind: '残高確認書', balanceDate: '2030/3/31', balance: '¥100,000,000', hash: 'sha256:aa' }, { refId: 'EV-2', kind: '契約書', hash: 'sha256:bb' }],
    },
    {
      id: 'L2', name: '第二信用金庫', balance: 50000000, kind: '短期借入金', repaid: 'いいえ', relatedParty: 'いいえ', contractFrom: '2026-04-01', contractTo: '2031-03-31',
      evidences: [{ refId: 'EV-3', kind: '確認書', balanceDate: '令和12年3月31日', balance: '50,000,000', hash: 'sha256:cc' }, { refId: 'EV-4', kind: '契約書', hash: 'sha256:dd' }],
    },
  ],
});

export type World = {
  db: DatabaseSync; app: ReturnType<typeof buildApp>['app']; users: ReturnType<typeof buildApp>['users']; svc: ReturnType<typeof buildApp>['svc'];
  login: (email: string) => Promise<TestClient>;
};

export async function setup(): Promise<World> {
  const db = openDb(':memory:', 'db');
  clock.now = new Date('2030-04-10T03:00:00Z');
  const { app, users, svc } = buildApp({ db, jwtSecret: SECRET, signingKey: SIGNING, now: () => clock.now, log: () => undefined, rate: { global: 100000 } });
  const h = await hashPassword(PW);
  const mk = (email: string, role: Role, tenantId = 't1', qualified = false) => users.createUser({ email, passwordHash: h, role, tenantId, qualified });
  mk('admin@t1.test', 'admin'); mk('s1@t1.test', 'staff'); mk('s2@t1.test', 'staff'); mk('rv-q@t1.test', 'reviewer', 't1', true); mk('rv-n@t1.test', 'reviewer', 't1', false);
  mk('auth@t1.test', 'authority', 't1', true); mk('qc@t1.test', 'qc');
  mk('admin@t2.test', 'admin', 't2'); mk('s1@t2.test', 'staff', 't2');
  const login = async (email: string) => { const c = createTestClient(app); const r = await c.post('/api/auth/login', { email, password: PW }); expect(r.status, JSON.stringify(r.body)).toBe(200); c.setToken(r.body.accessToken); return c; };
  return { db, app, users, svc, login };
}

/** 管理者として参照表とルールパッケージを登録する。 */
export async function seedReference(w: World, email = 'admin@t1.test') {
  const admin = await w.login(email);
  expect((await admin.post('/api/reference-tables/lender_master', { version: MASTER.version, body: MASTER })).status).toBe(201);
  expect((await admin.post('/api/reference-tables/procedure_sets', { version: PROCEDURES.version, body: PROCEDURES })).status).toBe(201);
  const pk = await admin.post('/api/packages', loanExistence);
  expect(pk.status, JSON.stringify(pk.body)).toBe(201);
  return admin;
}
export const newCase = (id: string, over: Record<string, unknown> = {}, raw: RawCase = rawCase()) => ({ caseId: id, title: `${id} 借入金`, gateMode: 'Hard', packageId: loanExistence.id, lenderMasterVersion: MASTER.version, procedureSetsVersion: PROCEDURES.version, raw, ...over });
