import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => void (value ? jar.set(name, value) : jar.delete(name)),
  }),
}));
class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
}));
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

import { signInWithMagicLink, signInWithOAuth, signInWithPassword, signOut, type AuthActionState } from './supabaseAuthActions';
import { GET } from './authCallbackRoute';

const SUPA = 'https://abcdefghijkl.supabase.co';
const idle: AuthActionState = { status: 'idle' };
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const session = { access_token: 'a.b.c', refresh_token: 'r', expires_in: 3600, token_type: 'bearer', user: { id: 'u1', email: 'a@example.com' } };
type Handler = (url: URL, init: RequestInit) => Response;
let handler: Handler;
const calls: { url: URL; body: unknown }[] = [];

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', SUPA);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.example.com');
  jar.clear();
  calls.length = 0;
  revalidatePath.mockClear();
  handler = () => new Response('not found', { status: 404 });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined });
      return handler(url, init);
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function redirectOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof RedirectSignal) return e.url;
    throw e;
  }
  throw new Error('redirect しませんでした');
}

describe('signInWithPassword', () => {
  it('成功したらセッションを Cookie に書き、検証済みの next へ', async () => {
    handler = (url) => (url.pathname === '/auth/v1/token' ? Response.json(session) : new Response('', { status: 404 }));
    const to = await redirectOf(signInWithPassword(idle, form({ email: ' A@Example.com ', password: 'password-1', next: '/projects?x=1' })));
    expect(to).toBe('/projects?x=1');
    expect(calls[0]!.url.searchParams.get('grant_type')).toBe('password');
    expect(calls[0]!.body).toMatchObject({ email: 'a@example.com', password: 'password-1' });
    expect([...jar.keys()]).toContain('sb-abcdefghijkl-auth-token');
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout');
  });
  it('外部の next は / にする', async () => {
    handler = () => Response.json(session);
    await expect(redirectOf(signInWithPassword(idle, form({ email: 'a@example.com', password: 'password-1', next: 'https://evil.example' })))).resolves.toBe('/');
  });
  it('認証の失敗はアカウントの有無を漏らさない文言、入力の誤りは通信せずに返す', async () => {
    handler = () => Response.json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, { status: 400 });
    await expect(signInWithPassword(idle, form({ email: 'a@example.com', password: 'password-1' }))).resolves.toEqual({
      status: 'error',
      message: 'メールアドレスまたはパスワードが違います',
    });
    const before = calls.length;
    const bad = await signInWithPassword(idle, form({ email: 'not-email', password: 'short' }));
    expect(bad.status).toBe('error');
    expect(Object.keys(bad.fieldErrors!)).toEqual(expect.arrayContaining(['email', 'password']));
    expect(calls.length).toBe(before);
  });
});

describe('signInWithMagicLink', () => {
  it('戻り先を /auth/callback にし、新規登録はさせない', async () => {
    handler = () => Response.json({});
    const r = await signInWithMagicLink(idle, form({ email: 'a@example.com', next: '/dashboard' }));
    expect(r.status).toBe('sent');
    expect(calls[0]!.url.pathname).toBe('/auth/v1/otp');
    expect(calls[0]!.url.searchParams.get('redirect_to')).toBe('https://app.example.com/auth/callback?next=%2Fdashboard');
    expect(calls[0]!.body).toMatchObject({ email: 'a@example.com', create_user: false });
  });
  it('未登録でも同じ応答（422）、レート制限は伝える', async () => {
    handler = () => Response.json({ code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' }, { status: 422 });
    expect((await signInWithMagicLink(idle, form({ email: 'nobody@example.com' }))).status).toBe('sent');
    handler = () => Response.json({ code: 429, error_code: 'over_email_send_rate_limit', msg: 'rate limit' }, { status: 429 });
    expect((await signInWithMagicLink(idle, form({ email: 'a@example.com' }))).status).toBe('error');
  });
});

describe('signInWithOAuth / signOut', () => {
  it('許可したプロバイダーだけ。認可 URL へ遷移し、PKCE の code_verifier を Cookie に置く', async () => {
    const to = await redirectOf(signInWithOAuth(form({ provider: 'github', next: '/dashboard' })));
    const u = new URL(to);
    expect(u.origin + u.pathname).toBe(`${SUPA}/auth/v1/authorize`);
    expect(u.searchParams.get('provider')).toBe('github');
    expect(u.searchParams.get('redirect_to')).toBe('https://app.example.com/auth/callback?next=%2Fdashboard');
    expect(u.searchParams.get('code_challenge_method')).toBe('s256');
    expect([...jar.keys()].some((k) => k.endsWith('-code-verifier'))).toBe(true);
    await expect(signInWithOAuth(form({ provider: 'evil' }))).rejects.toThrow();
  });
  it('サインアウトはログイン画面へ', async () => {
    await expect(redirectOf(signOut())).resolves.toBe('/login');
  });
});

describe('GET /auth/callback', () => {
  const get = (q: string) => GET(new Request(`https://internal-host:3000/auth/callback?${q}`));

  it('token_hash を確認し、同一オリジンの next へ（オリジンは NEXT_PUBLIC_SITE_URL）', async () => {
    handler = (url) => (url.pathname === '/auth/v1/verify' ? Response.json(session) : new Response('', { status: 404 }));
    const res = await get('token_hash=abc&type=email&next=%2Fdashboard');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('https://app.example.com/dashboard');
    expect(calls[0]!.body).toMatchObject({ token_hash: 'abc', type: 'email' });
  });
  it('オープンリダイレクトを防ぐ', async () => {
    handler = () => Response.json(session);
    for (const next of ['https://evil.example', '//evil.example', '/\\evil.example']) {
      const res = await get(`token_hash=abc&type=magiclink&next=${encodeURIComponent(next)}`);
      expect(res.headers.get('location')).toBe('https://app.example.com/');
    }
  });
  it('パスワード再設定は専用の画面へ', async () => {
    handler = () => Response.json(session);
    expect((await get('token_hash=abc&type=recovery&next=%2Fx')).headers.get('location')).toBe('https://app.example.com/account/reset-password');
  });
  it('code の交換に失敗（code_verifier がない）・期限切れ・不正なリンクはログイン画面へ', async () => {
    expect((await get('code=xyz')).headers.get('location')).toBe('https://app.example.com/login?error=auth_callback');
    handler = () => Response.json({ code: 403, error_code: 'otp_expired', msg: 'expired' }, { status: 403 });
    expect((await get('token_hash=abc&type=email')).headers.get('location')).toBe('https://app.example.com/login?error=link_expired');
    expect((await get('type=unknown')).headers.get('location')).toBe('https://app.example.com/login?error=invalid_link');
    expect((await get('error=access_denied&error_description=x')).headers.get('location')).toBe('https://app.example.com/login?error=auth_callback');
  });
});
