import { createHmac, randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// auth()（Clerk の API・Cookie に依存）だけを偽物にする。createRouteMatcher・clerkMiddleware・verifyWebhook は本物を使う。
const authMock = vi.fn();
vi.mock('@clerk/nextjs/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('@clerk/nextjs/server')>()), auth: () => authMock() }));

const { ClerkAuthError, clerkProxyHandler, handleClerkWebhook, isPublicRoute, requireClerkUser, withClerkAuth } = await import('./clerkNextjs');
type ProxyAuth = Parameters<typeof clerkProxyHandler>[0];

type FakeSession = { userId?: string; orgId?: string; orgRole?: string; orgSlug?: string; permissions?: string[] };
/** auth() が返す値の偽物（has は role / permission を見る）。 */
function session(s: FakeSession | null) {
  const redirectToSignIn = vi.fn(() => new Response(null, { status: 307, headers: { location: '/sign-in' } }));
  if (!s) return { isAuthenticated: false, userId: null, orgId: null, orgRole: null, orgSlug: null, has: () => false, redirectToSignIn };
  return {
    isAuthenticated: true,
    userId: s.userId ?? 'user_1',
    orgId: s.orgId,
    orgRole: s.orgRole,
    orgSlug: s.orgSlug,
    has: (p: { role?: string; permission?: string }) => (p.role ? p.role === s.orgRole : p.permission ? (s.permissions ?? []).includes(p.permission) : false),
    redirectToSignIn,
  };
}
const fakeAuth = (s: FakeSession | null) => {
  const value = session(s);
  return { fn: (async () => value) as unknown as ProxyAuth, value };
};
const req = (path: string, init?: ConstructorParameters<typeof NextRequest>[1]) => new NextRequest(`https://app.example.com${path}`, init);

describe('ルートの分類', () => {
  it('公開ルートは前方一致の (.*) と完全一致を区別する', () => {
    expect(isPublicRoute(req('/'))).toBe(true);
    expect(isPublicRoute(req('/sign-in/factor-one'))).toBe(true);
    expect(isPublicRoute(req('/api/webhooks/clerk'))).toBe(true);
    expect(isPublicRoute(req('/dashboard'))).toBe(false);
    expect(isPublicRoute(req('/api/webhooks/clerk/other'))).toBe(false);
  });
});

describe('clerkProxyHandler', () => {
  it('公開ルートは auth を見ずに通す', async () => {
    const auth = vi.fn();
    expect(await clerkProxyHandler(auth as unknown as ProxyAuth, req('/sign-up'))).toBeUndefined();
    expect(auth).not.toHaveBeenCalled();
  });
  it('未ログイン: API は 401 の JSON、画面はサインインへ（戻り先付き）', async () => {
    const api = await clerkProxyHandler(fakeAuth(null).fn, req('/api/projects'));
    expect(api?.status).toBe(401);
    expect(await api?.json()).toEqual({ error: 'unauthorized' });
    const a = fakeAuth(null);
    const page = await clerkProxyHandler(a.fn, req('/dashboard?tab=1'));
    expect(page?.status).toBe(307);
    expect(a.value.redirectToSignIn).toHaveBeenCalledWith({ returnBackUrl: 'https://app.example.com/dashboard?tab=1' });
  });
  it('ログイン済みなら保護ルートを通す', async () => {
    expect(await clerkProxyHandler(fakeAuth({}).fn, req('/dashboard'))).toBeUndefined();
  });
  it('管理ルート: 組織なし・admin でないなら 403（API）/ 403 ページへの書き換え（画面）', async () => {
    expect((await clerkProxyHandler(fakeAuth({}).fn, req('/api/admin/users')))?.status).toBe(403);
    expect((await clerkProxyHandler(fakeAuth({ orgId: 'org_1', orgRole: 'org:member' }).fn, req('/api/admin/users')))?.status).toBe(403);
    const page = await clerkProxyHandler(fakeAuth({ orgId: 'org_1', orgRole: 'org:member' }).fn, req('/admin'));
    expect(page?.status).toBe(403);
    expect(page?.headers.get('x-middleware-rewrite')).toBe('https://app.example.com/403');
    expect(await clerkProxyHandler(fakeAuth({ orgId: 'org_1', orgRole: 'org:admin' }).fn, req('/admin/settings'))).toBeUndefined();
  });
});

describe('requireClerkUser / withClerkAuth', () => {
  beforeEach(() => authMock.mockReset());
  it('未ログインは 401、ログイン済みはユーザーと組織を返す', async () => {
    authMock.mockResolvedValue(session(null));
    await expect(requireClerkUser()).rejects.toMatchObject({ status: 401 });
    authMock.mockResolvedValue(session({ userId: 'user_9', orgId: 'org_1', orgRole: 'org:member', orgSlug: 'acme' }));
    await expect(requireClerkUser()).resolves.toEqual({ userId: 'user_9', orgId: 'org_1', orgRole: 'org:member', orgSlug: 'acme' });
  });
  it('組織が要るのに未選択、ロール・権限が足りないなら 403', async () => {
    authMock.mockResolvedValue(session({}));
    await expect(requireClerkUser({ requireOrg: true })).rejects.toMatchObject({ status: 403, message: '組織を選択してください' });
    authMock.mockResolvedValue(session({ orgId: 'org_1', orgRole: 'org:member' }));
    await expect(requireClerkUser({ role: 'org:admin' })).rejects.toBeInstanceOf(ClerkAuthError);
    await expect(requireClerkUser({ permission: 'org:invoices:manage' })).rejects.toMatchObject({ status: 403 });
    authMock.mockResolvedValue(session({ orgId: 'org_1', orgRole: 'org:member', permissions: ['org:invoices:manage'] }));
    await expect(requireClerkUser({ permission: 'org:invoices:manage' })).resolves.toMatchObject({ orgId: 'org_1' });
  });
  it('withClerkAuth は 401 / 403 を JSON にし、通れば本体にユーザーを渡す', async () => {
    const route = withClerkAuth({ role: 'org:admin' }, async (_req, user) => Response.json({ by: user.userId }));
    authMock.mockResolvedValue(session(null));
    expect((await route(new Request('https://x/api'), {})).status).toBe(401);
    authMock.mockResolvedValue(session({ orgId: 'o', orgRole: 'org:member' }));
    expect((await route(new Request('https://x/api'), {})).status).toBe(403);
    authMock.mockResolvedValue(session({ userId: 'user_a', orgId: 'o', orgRole: 'org:admin' }));
    expect(await (await route(new Request('https://x/api'), {})).json()).toEqual({ by: 'user_a' });
  });
});

describe('handleClerkWebhook（本物の verifyWebhook で署名を検証）', () => {
  const secretBytes = randomBytes(24);
  const signingSecret = `whsec_${secretBytes.toString('base64')}`;
  const signed = (payload: unknown, o: { id?: string; tamper?: boolean; ts?: number } = {}) => {
    const body = JSON.stringify(payload);
    const id = o.id ?? `msg_${randomBytes(6).toString('hex')}`;
    const ts = String(o.ts ?? Math.floor(Date.now() / 1000));
    const sig = createHmac('sha256', secretBytes).update(`${id}.${ts}.${body}`).digest('base64');
    return req('/api/webhooks/clerk', {
      method: 'POST',
      body: o.tamper ? body.replace('user_1', 'user_X') : body,
      headers: { 'content-type': 'application/json', 'svix-id': id, 'svix-timestamp': ts, 'svix-signature': `v1,${sig}` },
    });
  };
  const userCreated = { type: 'user.created', object: 'event', data: { id: 'user_1', email_addresses: [] }, event_attributes: {}, timestamp: 0, instance_id: 'ins_1' };

  it('署名が正しければ種類ごとの処理を呼ぶ', async () => {
    const onCreated = vi.fn();
    const res = await handleClerkWebhook(signed(userCreated), { 'user.created': onCreated }, { signingSecret });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, handled: true });
    expect(onCreated.mock.calls[0]![0]).toMatchObject({ type: 'user.created', data: { id: 'user_1' } });
  });
  it('本文の改ざん・古いタイムスタンプ・署名ヘッダーなしは 400', async () => {
    const h = { 'user.created': vi.fn() };
    expect((await handleClerkWebhook(signed(userCreated, { tamper: true }), h, { signingSecret })).status).toBe(400);
    expect((await handleClerkWebhook(signed(userCreated, { ts: Math.floor(Date.now() / 1000) - 3600 }), h, { signingSecret })).status).toBe(400);
    expect((await handleClerkWebhook(req('/api/webhooks/clerk', { method: 'POST', body: '{}' }), h, { signingSecret })).status).toBe(400);
    expect(h['user.created']).not.toHaveBeenCalled();
  });
  it('処理しない種類は 200 で受け流し、処理の失敗は 500（再送させる）', async () => {
    expect(await (await handleClerkWebhook(signed({ ...userCreated, type: 'session.created' }), {}, { signingSecret })).json()).toEqual({ received: true, handled: false });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await handleClerkWebhook(signed(userCreated), { 'user.created': () => { throw new Error('db down'); } }, { signingSecret });
    expect(res.status).toBe(500);
  });
  it('処理済みの svix-id は捨て、成功したときだけ記録する', async () => {
    const done = new Set<string>();
    const opts = { signingSecret, alreadyProcessed: async (id: string) => done.has(id), markProcessed: async (id: string) => void done.add(id) };
    const onCreated = vi.fn();
    expect(await (await handleClerkWebhook(signed(userCreated, { id: 'msg_1' }), { 'user.created': onCreated }, opts)).json()).toMatchObject({ handled: true });
    expect(await (await handleClerkWebhook(signed(userCreated, { id: 'msg_1' }), { 'user.created': onCreated }, opts)).json()).toMatchObject({ duplicate: true });
    expect(onCreated).toHaveBeenCalledTimes(1);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await handleClerkWebhook(signed(userCreated, { id: 'msg_2' }), { 'user.created': () => { throw new Error('x'); } }, opts);
    expect(done.has('msg_2')).toBe(false);
  });
});
