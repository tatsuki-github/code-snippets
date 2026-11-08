import { DatabaseSync } from 'node:sqlite';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildApp } from '../src/app';
import { createTestClient, type TestClient } from '../src/lib/apiTestKit';
import { totp } from '../src/lib/totp';

export const PW = 'correct horse battery';
export const SECRET = 'channel-secret-for-tests';
export const SITE = 'https://shop.example.com';
export const KEY = randomBytes(32).toString('base64');

export async function world(o: { start?: string; rate?: { signup?: number; sdk?: number } } = {}) {
  let t = new Date(o.start ?? '2026-11-09T01:00:00Z');
  const clock = { get: () => t, set: (iso: string) => { t = new Date(iso); }, advance: (ms: number) => { t = new Date(t.getTime() + ms); } };
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of ['rbac_schema.sql', 'audit_log.sql', 'app_schema.sql']) db.exec(readFileSync(join(import.meta.dirname, '../db', f), 'utf8'));
  const built = buildApp({ db, jwtSecret: 'x'.repeat(40), accessTtlSec: 365 * 24 * 3600, encryptionKeys: [{ id: 'k1', key: KEY }], activeKeyId: 'k1', baseUrl: 'https://app.example.com', now: () => t, log: () => {}, rate: { global: 1_000_000, ...o.rate } });
  const client = () => createTestClient(built.app);
  const login = async (email: string, otp?: string): Promise<TestClient> => {
    const c = client();
    const r = await c.post('/api/auth/login', { email, password: PW, ...(otp ? { otp } : {}) });
    if (r.status !== 200) throw new Error(`login failed ${r.status} ${JSON.stringify(r.body)}`);
    c.setToken(r.body.accessToken);
    return c;
  };
  const userId = (email: string) => (db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number }).id;
  /** 二要素認証を有効にする。秘密鍵とリカバリーコードを返す。 */
  const enableMfa = async (c: TestClient) => {
    const s = (await c.post('/api/mfa/setup')).body as { secret: string };
    const r = await c.post('/api/mfa/enable', { code: await totp(s.secret, { now: t.getTime() }) });
    if (r.status !== 200) throw new Error(`enable failed ${r.status}`);
    return { secret: s.secret, recoveryCodes: r.body.recoveryCodes as string[] };
  };
  const signup = async (orgName: string, email: string) => {
    const r = await client().post('/api/signup', { orgName, email, password: PW });
    if (r.status !== 201) throw new Error(`signup failed ${r.status} ${JSON.stringify(r.body)}`);
  };
  // 組織 A: オーナー(MFA 有効)と配信アカウント。組織 B: 別の会社
  await signup('A社', 'owner@a.example.com');
  await signup('B社', 'owner@b.example.com');
  const ownerA = await login('owner@a.example.com'); // 有効化の前に取得したセッションは、有効化後も使える
  const ownerAmfa = await enableMfa(ownerA);
  const ownerB = await login('owner@b.example.com');
  const mkAccount = async (c: TestClient, name: string, secret = SECRET) => (await c.post('/api/accounts', { name, allowedOrigins: [SITE], channelSecret: secret })).body.account as { id: string; sdkKey: string };
  const accA = await mkAccount(ownerA, 'A社 公式アカウント');
  const accA2 = await mkAccount(ownerA, 'A社 サブ');
  const accB = await mkAccount(ownerB, 'B社 公式アカウント', 'another-company-secret'); // 会社ごとに別の署名鍵

  /** 招待してメールのリンクから登録する。招待の許可内容は招待側で固定される。 */
  const emailBody = (to: string) => (db.prepare('SELECT body FROM emails WHERE to_email = ? ORDER BY id DESC').get(to) as { body: string } | undefined)?.body ?? '';
  const tokenOf = (to: string) => /token=([A-Za-z0-9_-]+)/.exec(emailBody(to))?.[1] ?? '';
  const addMember = async (email: string, accountRoles: { accountId: string; role: string }[], orgRole = 'member') => {
    const inv = await ownerA.post('/api/invitations', { email, orgRole, accountRoles });
    if (inv.status !== 201) throw new Error(`invite failed ${inv.status} ${JSON.stringify(inv.body)}`);
    const acc = await client().post('/api/invitations/accept', { token: tokenOf(email), password: PW });
    if (acc.status !== 201) throw new Error(`accept failed ${acc.status} ${JSON.stringify(acc.body)}`);
    return login(email);
  };
  const viewer = await addMember('viewer@a.example.com', [{ accountId: accA.id, role: 'viewer' }]);
  const editor = await addMember('editor@a.example.com', [{ accountId: accA.id, role: 'editor' }]);
  const admin = await addMember('admin@a.example.com', [{ accountId: accA.id, role: 'admin' }]);

  const popup = (o: object = {}) => ({
    name: '初回クーポン', trigger: { type: 'page_load', delaySec: 3 }, urlPatterns: [], cap: { mode: 'once' },
    design: { title: '初回限定 10% OFF', body: 'ご利用ありがとうございます', buttonLabel: '使う', buttonUrl: 'https://shop.example.com/coupon', position: 'center', accent: '#2563eb' }, ...o,
  });
  const visitorId = () => randomBytes(12).toString('hex');
  const sdk = (key: string, url: string, visitor: string, origin?: string) => client().request('GET', `/sdk/${key}/popup?url=${encodeURIComponent(url)}&visitor=${visitor}`, undefined, origin ? { origin } : {});
  const shown = (key: string, popupId: string, visitor: string) => client().post(`/sdk/${key}/impressions`, { popupId, visitor });
  /** 配信中のポップアップを作る(オーナーは MFA 有効なので有効化できる)。 */
  const live = async (o: object = {}, acc = accA) => {
    const id = (await ownerA.post(`/api/accounts/${acc.id}/popups`, popup(o))).body.popup.id as string;
    const r = await ownerA.post(`/api/accounts/${acc.id}/popups/${id}/activate`);
    if (r.status !== 200) throw new Error(`activate failed ${r.status} ${JSON.stringify(r.body)}`);
    return id;
  };
  const sign = (body: string, secret = SECRET) => createHmac('sha256', secret).update(body).digest('base64');
  const postEvents = (key: string, events: object[], secret = SECRET, sig?: string) => {
    const body = JSON.stringify({ events });
    return client().request('POST', `/webhooks/messages/${key}`, JSON.parse(body), { 'x-line-signature': sig ?? sign(body, secret) });
  };
  return { db, ...built, client, login, userId, enableMfa, ownerA, ownerAmfa, ownerB, viewer, editor, admin, accA, accA2, accB, tokenOf, emailBody, addMember, popup, visitorId, sdk, shown, live, sign, postEvents, clock };
}
export type World = Awaited<ReturnType<typeof world>>;
