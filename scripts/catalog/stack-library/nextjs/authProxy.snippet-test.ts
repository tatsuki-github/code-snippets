import { SignJWT } from 'jose';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { createAuthProxy, createJoseVerifier, matchesPath, safeCallbackUrl, type VerifySession } from './authProxy';

const SECRET = 'test-secret-test-secret-test-secret-0123';
const key = new TextEncoder().encode(SECRET);
const sign = (sub: string, exp: string | number = '1h', iss = 'my-app') =>
  new SignJWT({ role: 'member' }).setProtectedHeader({ alg: 'HS256' }).setSubject(sub).setIssuer(iss).setIssuedAt().setExpirationTime(exp).sign(key);
const verifySession = createJoseVerifier({ secret: SECRET, issuer: 'my-app' });
const proxy = createAuthProxy({ protectedPaths: ['/dashboard', '/api/private'], publicPaths: ['/api/private/webhook'], verifySession });
const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(new URL(path, 'https://app.example.com'), { headers });

describe('matchesPath / safeCallbackUrl', () => {
  it('境界つきの前方一致', () => {
    expect(matchesPath('/dashboard', ['/dashboard'])).toBe(true);
    expect(matchesPath('/dashboard/a/b', ['/dashboard/*'])).toBe(true);
    expect(matchesPath('/dashboards', ['/dashboard'])).toBe(false);
    expect(matchesPath('/anything', ['/'])).toBe(true);
  });
  it('callbackUrl はサイト内のパスだけ通す', () => {
    expect(safeCallbackUrl('/dashboard?tab=1#x')).toBe('/dashboard?tab=1#x');
    for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', 'javascript:alert(1)', '/a\nb', '', null]) expect(safeCallbackUrl(bad)).toBe('/');
  });
});

describe('createJoseVerifier', () => {
  it('正しいトークンは Session、期限切れ・署名違い・iss 違い・壊れた値は null', async () => {
    expect(await verifySession(await sign('u1'))).toMatchObject({ userId: 'u1', claims: { role: 'member' } });
    expect(await verifySession(await sign('u1', Math.floor(Date.now() / 1000) - 60))).toBeNull();
    expect(await verifySession(await sign('u1', '1h', 'other'))).toBeNull();
    const forged = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject('u1').setExpirationTime('1h').sign(new TextEncoder().encode('x'.repeat(40)));
    expect(await verifySession(forged)).toBeNull();
    expect(await verifySession('not-a-jwt')).toBeNull();
  });
  it('短すぎる鍵・指定の重複は設定の誤りとして拒む', () => {
    expect(() => createJoseVerifier({ secret: 'short' })).toThrow(/32 バイト/);
    expect(() => createJoseVerifier({})).toThrow(/どちらか一方/);
  });
});

describe('createAuthProxy', () => {
  it('未ログインのページは /login?callbackUrl=<パス+クエリ> へリダイレクト', async () => {
    const res = await proxy(req('/dashboard/reports?month=2026-11'));
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get('location')!);
    expect(loc.pathname).toBe('/login');
    expect(loc.searchParams.get('callbackUrl')).toBe('/dashboard/reports?month=2026-11');
  });

  it('未ログインの API は 401 の JSON', async () => {
    const res = await proxy(req('/api/private/items'));
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: 'unauthorized' });
  });

  it('publicPaths と保護外のパスは素通し', async () => {
    expect((await proxy(req('/api/private/webhook'))).headers.get('x-middleware-next')).toBe('1');
    expect((await proxy(req('/about'))).headers.get('x-middleware-next')).toBe('1');
  });

  it('ログイン済みなら通し、下流へ x-user-id を渡す', async () => {
    const res = await proxy(req('/dashboard', { cookie: `session=${await sign('u42')}` }));
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('x-middleware-request-x-user-id')).toBe('u42');
  });

  it('外から送られた x-user-id は消す（偽装対策）', async () => {
    const res = await proxy(req('/about', { 'x-user-id': 'admin' }));
    expect(res.headers.get('x-middleware-request-x-user-id')).toBeNull();
    expect(res.headers.get('x-middleware-override-headers') ?? '').not.toContain('x-user-id');
  });

  it('検証に失敗した Cookie は消してからリダイレクトする', async () => {
    const res = await proxy(req('/dashboard', { cookie: 'session=broken' }));
    expect(res.status).toBe(307);
    expect(res.headers.get('set-cookie')).toMatch(/session=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i);
  });

  it('ログイン済みで /login を開くと callbackUrl（サイト内だけ）へ戻す', async () => {
    const cookie = `session=${await sign('u1')}`;
    const back = await proxy(req('/login?callbackUrl=%2Fdashboard%3Ftab%3D2', { cookie }));
    expect(new URL(back.headers.get('location')!).pathname + new URL(back.headers.get('location')!).search).toBe('/dashboard?tab=2');
    const evil = await proxy(req('/login?callbackUrl=%2F%2Fevil.example', { cookie }));
    expect(new URL(evil.headers.get('location')!).href).toBe('https://app.example.com/');
  });

  it('allowBearer なら Authorization: Bearer も受け付け、401 に WWW-Authenticate を付ける', async () => {
    const api = createAuthProxy({ protectedPaths: ['/api'], verifySession, allowBearer: true });
    expect((await api(req('/api/me', { authorization: `Bearer ${await sign('u7')}` }))).headers.get('x-middleware-request-x-user-id')).toBe('u7');
    const res = await api(req('/api/me'));
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toBe('Bearer');
  });

  it('verifySession は差し替えられる（Auth.js などのセッション確認に置き換える）', async () => {
    const custom: VerifySession = async (t) => (t === 'ok' ? { userId: 'x', claims: {} } : null);
    const p = createAuthProxy({ protectedPaths: ['/'], publicPaths: ['/login'], verifySession: custom, cookieName: 'sid' });
    expect((await p(req('/', { cookie: 'sid=ok' }))).headers.get('x-middleware-next')).toBe('1');
    expect((await p(req('/login'))).headers.get('x-middleware-next')).toBe('1');
    expect((await p(req('/'))).status).toBe(307);
  });
});
