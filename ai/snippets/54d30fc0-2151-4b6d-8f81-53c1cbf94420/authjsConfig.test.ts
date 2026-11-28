import { describe, expect, it, vi } from 'vitest';

// next-auth 本体は Next.js の実行環境（next/server の解決）を前提にするため、NextAuth() だけを偽物にする。
// プロバイダー（@auth/core）と callbacks は本物を使う。
vi.mock('next-auth', () => ({
  default: () => ({ handlers: { GET: vi.fn(), POST: vi.fn() }, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }),
}));
import {
  decideAccess,
  decideSignIn,
  emailDomain,
  getSessionUser,
  hasRole,
  jwtWithRole,
  parseList,
  policyFromEnv,
  resolveRole,
  safeRedirect,
  sessionWithRole,
  type AccessRules,
  type SignInPolicy,
} from './authjsPolicy';

const policy: SignInPolicy = {
  allowedDomains: ['example.co.jp'],
  allowedTenantIds: ['11111111-1111-1111-1111-111111111111'],
  adminEmails: ['boss@example.co.jp'],
  entraRoleMap: { 'App.Admin': 'admin', 'App.Viewer': 'viewer' },
};
const google = { provider: 'google' };
const entra = { provider: 'microsoft-entra-id' };
const github = { provider: 'github' };
const TID = '11111111-1111-1111-1111-111111111111';

describe('parseList / emailDomain', () => {
  it('カンマ区切りを小文字にし、@ と空要素を除く', () => {
    expect(parseList(' Example.co.jp, @Sub.Example.com ,, ')).toEqual(['example.co.jp', 'sub.example.com']);
    expect(parseList(undefined)).toEqual([]);
  });
  it('メールのドメインを取り出す。形が不正なら null', () => {
    expect(emailDomain('Taro@Example.CO.JP')).toBe('example.co.jp');
    expect(emailDomain('no-at-mark')).toBeNull();
    expect(emailDomain('a@localhost')).toBeNull();
    expect(emailDomain(null)).toBeNull();
  });
});

describe('decideSignIn', () => {
  it('Google は email_verified が true で、許可ドメインなら通す', () => {
    expect(decideSignIn({ user: { email: 'Taro@example.co.jp' }, account: google, profile: { email_verified: true } }, policy)).toEqual({ ok: true, email: 'taro@example.co.jp' });
  });
  it('Google でもメール未確認なら拒否する', () => {
    expect(decideSignIn({ user: { email: 'taro@example.co.jp' }, account: google, profile: { email_verified: false } }, policy)).toEqual({ ok: false, reason: 'unverified-email' });
  });
  it('許可していないドメインと、ドメインの末尾だけ一致する偽装を拒否する', () => {
    const p = { email_verified: true };
    expect(decideSignIn({ user: { email: 'x@other.com' }, account: google, profile: p }, policy)).toMatchObject({ ok: false, reason: 'domain' });
    expect(decideSignIn({ user: { email: 'x@evilexample.co.jp' }, account: google, profile: p }, policy)).toMatchObject({ ok: false, reason: 'domain' });
    expect(decideSignIn({ user: { email: 'x@sub.example.co.jp' }, account: google, profile: p }, policy)).toMatchObject({ ok: false, reason: 'domain' });
    expect(decideSignIn({ user: { email: 'x@sub.example.co.jp' }, account: google, profile: p }, { ...policy, allowSubdomains: true })).toMatchObject({ ok: true });
  });
  it('Entra は tid が許可テナントのときだけ通す', () => {
    expect(decideSignIn({ user: { email: 'a@example.co.jp' }, account: entra, profile: { tid: TID } }, policy)).toMatchObject({ ok: true });
    expect(decideSignIn({ user: { email: 'a@example.co.jp' }, account: entra, profile: { tid: '22222222-2222-2222-2222-222222222222' } }, policy)).toEqual({ ok: false, reason: 'tenant' });
    expect(decideSignIn({ user: { email: 'a@example.co.jp' }, account: entra, profile: {} }, policy)).toEqual({ ok: false, reason: 'tenant' });
  });
  it('GitHub は既定では未確認扱い。trustGitHubEmail で許す', () => {
    expect(decideSignIn({ user: { email: 'a@example.co.jp' }, account: github }, policy)).toEqual({ ok: false, reason: 'unverified-email' });
    expect(decideSignIn({ user: { email: 'a@example.co.jp' }, account: github }, { ...policy, trustGitHubEmail: true })).toMatchObject({ ok: true });
  });
  it('メールがなければ拒否する。user にないときは profile.email を使う', () => {
    expect(decideSignIn({ user: {}, account: google, profile: { email_verified: true } }, policy)).toEqual({ ok: false, reason: 'no-email' });
    expect(decideSignIn({ user: {}, account: google, profile: { email: 'b@example.co.jp', email_verified: true } }, policy)).toMatchObject({ ok: true });
  });
  it('allowAnyDomain でもメールの確認は要る', () => {
    const open: SignInPolicy = { allowedDomains: [], allowAnyDomain: true };
    expect(decideSignIn({ user: { email: 'x@any.dev' }, account: google, profile: { email_verified: true } }, open)).toMatchObject({ ok: true });
    expect(decideSignIn({ user: { email: 'x@any.dev' }, account: github }, open)).toMatchObject({ ok: false, reason: 'unverified-email' });
  });
});

describe('ロール', () => {
  it('admin のメール → Entra のアプリ ロール（高い方）→ 既定の順に決める', () => {
    expect(resolveRole('Boss@example.co.jp', undefined, policy)).toBe('admin');
    expect(resolveRole('a@example.co.jp', { roles: ['App.Viewer', 'App.Admin', 'Unknown'] }, policy)).toBe('admin');
    expect(resolveRole('a@example.co.jp', { roles: ['App.Viewer'] }, policy)).toBe('viewer');
    expect(resolveRole('a@example.co.jp', { roles: 'App.Admin' }, policy)).toBe('member');
    expect(resolveRole('a@example.co.jp', undefined, { ...policy, defaultRole: 'viewer' })).toBe('viewer');
  });
  it('hasRole は viewer < member < admin', () => {
    expect(hasRole('admin', 'member')).toBe(true);
    expect(hasRole('member', 'member')).toBe(true);
    expect(hasRole('viewer', 'member')).toBe(false);
    expect(hasRole(null, 'viewer')).toBe(false);
  });
});

describe('jwt / session コールバック', () => {
  it('サインイン直後（account あり）にロールと provider を載せる', () => {
    const t = jwtWithRole({ token: { sub: 'u1', email: 'boss@example.co.jp' }, account: entra, profile: {}, user: { email: 'boss@example.co.jp' } }, policy);
    expect(t).toMatchObject({ sub: 'u1', role: 'admin', provider: 'microsoft-entra-id' });
  });
  it('以後はトークンの値を使い、不正な role は落とす', () => {
    expect(jwtWithRole({ token: { sub: 'u1', role: 'member' } }, policy).role).toBe('member');
    expect(jwtWithRole({ token: { sub: 'u1', role: 'superuser' } }, policy).role).toBeUndefined();
  });
  it('session.user に id と role を写し、getSessionUser で取り出せる', () => {
    const s = sessionWithRole({ user: { email: 'a@example.co.jp', name: 'A' }, expires: '2030-01-01T00:00:00.000Z' }, { sub: 'u1', role: 'member' });
    expect(s.user).toEqual({ id: 'u1', email: 'a@example.co.jp', name: 'A', image: null, role: 'member' });
    expect(getSessionUser(s)).toEqual(s.user);
  });
  it('token に role がなければ最小の viewer にする', () => {
    expect(sessionWithRole({ expires: 'x' }, { sub: 'u1' }).user.role).toBe('viewer');
  });
  it('getSessionUser は未ログイン・形が不正なら null', () => {
    expect(getSessionUser(null)).toBeNull();
    expect(getSessionUser({ user: { id: 'u1', role: 'root' } })).toBeNull();
    expect(getSessionUser({ user: { id: '', role: 'admin' } })).toBeNull();
  });
});

describe('safeRedirect', () => {
  const base = 'https://app.example.co.jp';
  it('相対パスと同じオリジンは通し、他のオリジンとプロトコル相対は既定に戻す', () => {
    expect(safeRedirect('/dashboard?x=1', base)).toBe(`${base}/dashboard?x=1`);
    expect(safeRedirect(`${base}/a`, base)).toBe(`${base}/a`);
    expect(safeRedirect('https://evil.example.com/a', base)).toBe(base);
    expect(safeRedirect('//evil.example.com', base)).toBe(base);
    expect(safeRedirect('javascript:alert(1)', base)).toBe(base);
  });
});

describe('decideAccess', () => {
  const rules: AccessRules = { publicPaths: ['/', '/login', '/api/auth'], roleRequired: [{ prefix: '/admin', role: 'admin' }, { prefix: '/admin/reports', role: 'member' }] };
  const member = { id: 'u1', email: null, name: null, image: null, role: 'member' as const };
  it('公開パスはログインなしで通す（/ は完全一致）', () => {
    expect(decideAccess('/', null, rules)).toBe('allow');
    expect(decideAccess('/api/auth/callback/google', null, rules)).toBe('allow');
    expect(decideAccess('/dashboard', null, rules)).toBe('login');
    expect(decideAccess('/loginx', null, rules)).toBe('login');
  });
  it('ロールが要るパスは不足なら forbidden。長い prefix のルールを優先する', () => {
    expect(decideAccess('/admin', member, rules)).toBe('forbidden');
    expect(decideAccess('/admin/users', member, rules)).toBe('forbidden');
    expect(decideAccess('/admin/reports/1', member, rules)).toBe('allow');
    expect(decideAccess('/administrator', member, rules)).toBe('allow');
    expect(decideAccess('/admin', { ...member, role: 'admin' }, rules)).toBe('allow');
  });
});

describe('policyFromEnv', () => {
  it('環境変数から読む', () => {
    const p = policyFromEnv({ AUTH_ALLOWED_DOMAINS: 'example.co.jp', AUTH_ADMIN_EMAILS: 'Boss@example.co.jp', AUTH_TRUST_GITHUB_EMAIL: 'true' });
    expect(p).toMatchObject({ allowedDomains: ['example.co.jp'], adminEmails: ['boss@example.co.jp'], trustGitHubEmail: true, allowAnyDomain: false });
  });
});

describe('createAuthConfig（next-auth の設定）', () => {
  const env = { AUTH_SECRET: 'x'.repeat(32), AUTH_ALLOWED_DOMAINS: 'example.co.jp', AUTH_GOOGLE_ID: 'gid', AUTH_GOOGLE_SECRET: 'gsecret' };
  it('環境変数があるプロバイダーだけを有効にし、JWT セッションにする', async () => {
    const { createAuthConfig } = await import('./authjsConfig');
    const c = createAuthConfig(env);
    expect(c.providers.map((p) => (typeof p === 'function' ? p() : p).id)).toEqual(['google']);
    expect(c.session).toEqual({ strategy: 'jwt', maxAge: 8 * 60 * 60 });
    const allowed = await c.callbacks!.signIn!({ user: { email: 'a@example.co.jp' }, account: { provider: 'google', type: 'oidc', providerAccountId: '1' }, profile: { email_verified: true } });
    expect(allowed).toBe(true);
  });
  it('AUTH_SECRET が短い・ドメイン未設定・プロバイダーなし・Entra の issuer なしはエラー', async () => {
    const { createAuthConfig } = await import('./authjsConfig');
    expect(() => createAuthConfig({ ...env, AUTH_SECRET: 'short' })).toThrow(/AUTH_SECRET/);
    expect(() => createAuthConfig({ ...env, AUTH_ALLOWED_DOMAINS: '' })).toThrow(/AUTH_ALLOWED_DOMAINS/);
    expect(() => createAuthConfig({ AUTH_SECRET: env.AUTH_SECRET, AUTH_ALLOWED_DOMAINS: 'example.co.jp' })).toThrow(/プロバイダー/);
    expect(() => createAuthConfig({ ...env, AUTH_MICROSOFT_ENTRA_ID_ID: 'id', AUTH_MICROSOFT_ENTRA_ID_SECRET: 's' })).toThrow(/ISSUER/);
  });
  it('authorized は API の未ログインに 401、権限不足に 403 を返す', async () => {
    const { NextRequest } = await import('next/server');
    const { createAuthConfig } = await import('./authjsConfig');
    const authorized = createAuthConfig(env).callbacks!.authorized!;
    const req = (path: string) => new NextRequest(`https://app.example.co.jp${path}`);
    expect(await authorized({ request: req('/'), auth: null })).toBe(true);
    expect(await authorized({ request: req('/dashboard'), auth: null })).toBe(false);
    expect(((await authorized({ request: req('/api/items'), auth: null })) as Response).status).toBe(401);
    const member = { user: { id: 'u1', role: 'member' }, expires: '2030-01-01T00:00:00.000Z' };
    expect(((await authorized({ request: req('/api/admin/users'), auth: member })) as Response).status).toBe(403);
    expect(((await authorized({ request: req('/admin'), auth: member })) as Response).headers.get('location')).toBe('https://app.example.co.jp/403');
  });
});
