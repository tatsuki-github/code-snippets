import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// next/headers の cookies() を、要求ごとの Cookie 置き場の偽物にする
const jar = new Map<string, string>();
let cookiesWritable = true;
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => {
      if (!cookiesWritable) throw new Error('Cookies can only be modified in a Server Action or Route Handler.');
      jar.set(name, value);
    },
  }),
}));
// 'server-only' はクライアントから import されたときに例外を投げる目印のパッケージ。テストでは空にする
vi.mock('server-only', () => ({}));

import { getSiteOrigin, isSecretKey, readSupabasePublicEnv, safeNextPath } from './supabaseClients';
import { createSupabaseServerClient, getCurrentUser } from './supabaseServer';
import { matchesPath, updateSession } from './supabaseProxy';
import { createSupabaseAdminClient } from './supabaseAdmin';

const URL_ = 'https://abcdefghijkl.supabase.co';
const COOKIE = 'sb-abcdefghijkl-auth-token';
const b64url = (s: string) => Buffer.from(s).toString('base64url');
/** 旧形式（JWT）のキー。署名は検証されないので中身だけ作る。 */
const legacyKey = (role: string) => `${b64url('{"alg":"HS256","typ":"JWT"}')}.${b64url(JSON.stringify({ role, iss: 'supabase' }))}.sig`;
/** @supabase/ssr が書くのと同じ形のセッション Cookie（base64- + base64url(JSON)）。HS256 の JWT は getUser で確かめられる。 */
function sessionCookie(sub = 'user-1') {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const access = `${b64url('{"alg":"HS256","typ":"JWT"}')}.${b64url(JSON.stringify({ sub, exp, email: 'a@example.com', role: 'authenticated' }))}.sig`;
  const session = { access_token: access, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: sub, email: 'a@example.com' } };
  return `base64-${b64url(JSON.stringify(session))}`;
}
const okUserFetch = vi.fn(async (input: RequestInfo | URL) => {
  const u = String(input instanceof Request ? input.url : input);
  if (u.endsWith('/auth/v1/user')) return Response.json({ id: 'user-1', aud: 'authenticated', email: 'a@example.com', app_metadata: {}, user_metadata: {}, created_at: '' });
  return new Response('not found', { status: 404 });
});

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', URL_);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  jar.clear();
  cookiesWritable = true;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('readSupabasePublicEnv', () => {
  it('URL の末尾の / を取り、旧 anon キーにも対応する', () => {
    expect(readSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: `${URL_}/`, NEXT_PUBLIC_SUPABASE_ANON_KEY: legacyKey('anon') })).toEqual({ url: URL_, publishableKey: legacyKey('anon') });
  });
  it('secret / service_role キーが公開用に入っていたら止める', () => {
    expect(() => readSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: URL_, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_x' })).toThrow(/secret/);
    expect(() => readSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: URL_, NEXT_PUBLIC_SUPABASE_ANON_KEY: legacyKey('service_role') })).toThrow(/secret/);
  });
  it('未設定・http（localhost 以外）を拒否する', () => {
    expect(() => readSupabasePublicEnv({})).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(() => readSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'http://db.example.com', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' })).toThrow(/https/);
    expect(readSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' }).url).toBe('http://127.0.0.1:54321');
    expect(() => readSupabasePublicEnv({ NEXT_PUBLIC_SUPABASE_URL: URL_ })).toThrow(/PUBLISHABLE_KEY/);
  });
  it('isSecretKey', () => {
    expect(isSecretKey('sb_secret_abc')).toBe(true);
    expect(isSecretKey('sb_publishable_abc')).toBe(false);
    expect(isSecretKey('not.a.jwt')).toBe(false);
  });
});

describe('safeNextPath / getSiteOrigin', () => {
  it.each([
    ['/dashboard?tab=1#top', '/dashboard?tab=1#top'],
    ['/a/../b', '/b'],
    ['https://evil.example/', '/'],
    ['//evil.example/x', '/'],
    ['/\\evil.example', '/'],
    ['/%5C%5Cevil.example', '/%5C%5Cevil.example'],
    ['javascript:alert(1)', '/'],
    ['/ok\nSet-Cookie:x', '/'],
    ['', '/'],
    [123, '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeNextPath(input)).toBe(expected);
  });
  it('長すぎる値と fallback', () => {
    expect(safeNextPath(`/${'a'.repeat(3000)}`, '/home')).toBe('/home');
  });
  it('サイトのオリジンは環境変数から（https 必須・localhost は http 可）', () => {
    expect(getSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'https://app.example.com/some/path' })).toBe('https://app.example.com');
    expect(getSiteOrigin({ NEXT_PUBLIC_VERCEL_URL: 'my-app-git-x.vercel.app' })).toBe('https://my-app-git-x.vercel.app');
    expect(getSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'http://localhost:3000' })).toBe('http://localhost:3000');
    expect(() => getSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'http://app.example.com' })).toThrow();
    expect(() => getSiteOrigin({})).toThrow(/NEXT_PUBLIC_SITE_URL/);
  });
});

describe('updateSession（proxy）', () => {
  it('保護パスで未ログインならログイン画面へ（next に元のパス）', async () => {
    const res = await updateSession(new NextRequest('https://app.example.com/dashboard/projects?tab=open'), { protectedPaths: ['/dashboard'] });
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('https://app.example.com/login?next=%2Fdashboard%2Fprojects%3Ftab%3Dopen');
  });
  it('保護外のパスはそのまま通す（接頭辞は区切りで判定）', async () => {
    const res = await updateSession(new NextRequest('https://app.example.com/dashboard-public'), { protectedPaths: ['/dashboard'] });
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(matchesPath('/dashboard', ['/dashboard'])).toBe(true);
    expect(matchesPath('/dashboard/x', ['/dashboard/'])).toBe(true);
  });
  it('ログイン済み（JWT を Auth サーバーで確認）なら保護パスを通し、ログイン画面からは next へ戻す', async () => {
    const headers = { cookie: `${COOKIE}=${sessionCookie()}` };
    const ok = await updateSession(new NextRequest('https://app.example.com/dashboard', { headers }), { protectedPaths: ['/dashboard'], fetch: okUserFetch });
    expect(ok.headers.get('location')).toBeNull();
    expect(okUserFetch).toHaveBeenCalled();
    const back = await updateSession(new NextRequest('https://app.example.com/login?next=%2Fsettings', { headers }), { fetch: okUserFetch });
    expect(back.headers.get('location')).toBe('https://app.example.com/settings');
    const evil = await updateSession(new NextRequest('https://app.example.com/login?next=https%3A%2F%2Fevil.example', { headers }), { fetch: okUserFetch });
    expect(evil.headers.get('location')).toBe('https://app.example.com/');
  });
  it('Auth サーバーがトークンを拒否したら未ログイン扱い', async () => {
    const rejecting = vi.fn(async () => Response.json({ code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' }, { status: 401 }));
    const res = await updateSession(new NextRequest('https://app.example.com/dashboard', { headers: { cookie: `${COOKIE}=${sessionCookie()}` } }), {
      protectedPaths: ['/dashboard'],
      fetch: rejecting,
    });
    expect(res.headers.get('location')).toMatch(/\/login\?next=%2Fdashboard$/);
  });
});

describe('createSupabaseServerClient / getCurrentUser', () => {
  it('next/headers の Cookie からセッションを読み、検証できれば利用者を返す', async () => {
    jar.set(COOKIE, sessionCookie('user-9'));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ id: 'user-9', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' })));
    await expect(getCurrentUser()).resolves.toEqual({ id: 'user-9', email: 'a@example.com', role: 'authenticated' });
  });
  it('Cookie がなければ null（通信しない）', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    await expect(getCurrentUser()).resolves.toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it('Server Component で Cookie を書けなくても例外にしない', async () => {
    cookiesWritable = false;
    const supabase = await createSupabaseServerClient();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ access_token: 'x', refresh_token: 'y', expires_in: 3600, token_type: 'bearer', user: { id: 'u' } })));
    await expect(supabase.auth.signInWithPassword({ email: 'a@example.com', password: 'pw-123456' })).resolves.toMatchObject({ error: null });
    expect(jar.size).toBe(0);
  });
});

describe('createSupabaseAdminClient', () => {
  it('secret キーだけを受け付ける', () => {
    expect(() => createSupabaseAdminClient({ SUPABASE_URL: URL_ })).toThrow(/SUPABASE_SECRET_KEY/);
    expect(() => createSupabaseAdminClient({ SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: 'sb_publishable_x' })).toThrow(/secret/);
    expect(() => createSupabaseAdminClient({ SUPABASE_SECRET_KEY: 'sb_secret_x' })).toThrow(/SUPABASE_URL/);
    const admin = createSupabaseAdminClient({ SUPABASE_URL: URL_, SUPABASE_SECRET_KEY: 'sb_secret_x' });
    expect(typeof admin.from).toBe('function');
  });
});
