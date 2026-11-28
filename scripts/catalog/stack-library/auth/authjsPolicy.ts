/**
 * Auth.js（next-auth v5）の callbacks と許可判定を、next-auth を読み込まない純粋な関数として切り出したもの。
 * - サインインを許すメールのドメイン（と Entra のテナント）の制限。メールが確認済みかはプロバイダーごとに判定する。
 * - ロール（admin / member / viewer）を JWT に載せ、session.user に写す。型拡張（declare module）は使わず、
 *   getSessionUser() で session から取り出して検証する。
 * - proxy.ts（Next.js 16 の旧 middleware）で使う、パスごとの到達判定。
 * 注意: GitHub のメールは確認済みとは限らない（primary のメールを採る）。ドメイン制限をかけるなら既定では GitHub を通さない。
 */
import { z } from 'zod';

export const APP_ROLES = ['viewer', 'member', 'admin'] as const;
export type AppRole = (typeof APP_ROLES)[number];
const roleSchema = z.enum(APP_ROLES);

export interface SignInPolicy {
  /** サインインを許すメールのドメイン（小文字。例: example.co.jp）。空なら allowAnyDomain が true のときだけ全員を通す。 */
  allowedDomains: string[];
  /** true なら allowedDomains のサブドメイン（sub.example.co.jp）も許す。既定 false。 */
  allowSubdomains?: boolean;
  /** ドメインを制限しない（一般公開のサービス）。明示したときだけ有効にする。 */
  allowAnyDomain?: boolean;
  /** Entra ID でサインインを許すテナント ID（tid）。空なら tid は見ない（ドメインだけで判定）。 */
  allowedTenantIds?: string[];
  /** GitHub の primary メールを確認済みとして扱う（GitHub 側で未確認のこともある）。既定 false。 */
  trustGitHubEmail?: boolean;
  /** admin にするメール（小文字）。 */
  adminEmails?: string[];
  /** Entra のアプリ ロール（roles クレーム）から AppRole への対応。例: { 'App.Admin': 'admin' }。 */
  entraRoleMap?: Record<string, AppRole>;
  /** 何にも当たらないときのロール。既定 'member'。 */
  defaultRole?: AppRole;
}

/** 'a.com, @B.com ,' → ['a.com', 'b.com']。環境変数（カンマ区切り）から読む用。 */
export function parseList(csv: string | undefined): string[] {
  return (csv ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean);
}

/** メールのドメイン（小文字）。形が不正なら null。 */
export function emailDomain(email: string | null | undefined): string | null {
  if (!email) return null;
  const m = /^[^\s@]+@([^\s@]+\.[^\s@]+)$/.exec(email.trim().toLowerCase());
  return m ? m[1]! : null;
}

export function isDomainAllowed(domain: string, policy: Pick<SignInPolicy, 'allowedDomains' | 'allowSubdomains'>): boolean {
  return policy.allowedDomains.some((d) => domain === d || (policy.allowSubdomains === true && domain.endsWith(`.${d}`)));
}

/** signIn コールバックに渡る値のうち、判定に使う部分。 */
export interface SignInInput {
  user: { email?: string | null };
  account?: { provider: string } | null;
  profile?: Record<string, unknown>;
}

export type SignInDecision = { ok: true; email: string } | { ok: false; reason: 'no-email' | 'unverified-email' | 'domain' | 'tenant' };

/** メールが確認済みと言えるか（プロバイダーごと）。 */
function isEmailVerified(provider: string, profile: Record<string, unknown> | undefined, policy: SignInPolicy): boolean {
  switch (provider) {
    case 'google':
      return profile?.email_verified === true;
    case 'github':
      return policy.trustGitHubEmail === true;
    default:
      // Entra（Workforce / External ID）: email クレームはテナントが発行したもの。tid の制限と合わせて使う。
      if (provider.startsWith('microsoft-entra-id') || provider.startsWith('entra')) return true;
      return profile?.email_verified === true;
  }
}

/** サインインを許すか。理由付きで返す（ログに残す用。画面には出しすぎない）。 */
export function decideSignIn(input: SignInInput, policy: SignInPolicy): SignInDecision {
  const provider = input.account?.provider ?? '';
  const email = (input.user.email ?? (typeof input.profile?.email === 'string' ? input.profile.email : null))?.trim().toLowerCase() ?? null;
  const domain = emailDomain(email);
  if (!email || !domain) return { ok: false, reason: 'no-email' };
  if (policy.allowedTenantIds?.length && provider.startsWith('microsoft-entra-id')) {
    const tid = typeof input.profile?.tid === 'string' ? input.profile.tid.toLowerCase() : '';
    if (!policy.allowedTenantIds.map((t) => t.toLowerCase()).includes(tid)) return { ok: false, reason: 'tenant' };
  }
  if (policy.allowAnyDomain === true) return isEmailVerified(provider, input.profile, policy) ? { ok: true, email } : { ok: false, reason: 'unverified-email' };
  if (!isEmailVerified(provider, input.profile, policy)) return { ok: false, reason: 'unverified-email' };
  if (!isDomainAllowed(domain, policy)) return { ok: false, reason: 'domain' };
  return { ok: true, email };
}

/** サインイン時のロールを決める（admin のメール一覧 → Entra のアプリ ロール → 既定）。 */
export function resolveRole(email: string, profile: Record<string, unknown> | undefined, policy: SignInPolicy): AppRole {
  if (policy.adminEmails?.includes(email.toLowerCase())) return 'admin';
  const roles = Array.isArray(profile?.roles) ? profile.roles.filter((r): r is string => typeof r === 'string') : [];
  const mapped = roles.map((r) => policy.entraRoleMap?.[r]).filter((r): r is AppRole => r !== undefined);
  if (mapped.length) return mapped.reduce((a, b) => (roleRank(b) > roleRank(a) ? b : a));
  return policy.defaultRole ?? 'member';
}

const roleRank = (r: AppRole) => APP_ROLES.indexOf(r);

/** role が required 以上か（viewer < member < admin）。 */
export function hasRole(role: AppRole | null | undefined, required: AppRole): boolean {
  return role != null && roleRank(role) >= roleRank(required);
}

/** JWT に載せる独自のクレーム。 */
export interface AppTokenClaims {
  role?: AppRole;
  provider?: string;
}

/**
 * jwt コールバックの中身。サインイン直後（account がある）にだけロールを決め、以後はトークンの値を使う。
 * ロールを変えたら再サインインが要る（JWT セッションのため）。即時に反映するならここで DB を引く。
 */
export function jwtWithRole<T extends Record<string, unknown>>(
  params: { token: T; account?: { provider: string } | null; profile?: Record<string, unknown>; user?: { email?: string | null } },
  policy: SignInPolicy,
): T & AppTokenClaims {
  const { token, account, profile, user } = params;
  if (account) {
    const email = (user?.email ?? (typeof token.email === 'string' ? token.email : '')).toLowerCase();
    return { ...token, role: resolveRole(email, profile, policy), provider: account.provider };
  }
  const role = roleSchema.safeParse(token.role);
  return { ...token, role: role.success ? role.data : undefined };
}

/** アプリで使うセッションのユーザー。 */
export interface AppSessionUser {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  role: AppRole;
}

/** session コールバックの中身。token の sub と role を session.user に写す。 */
export function sessionWithRole<S extends { user?: { email?: string | null; name?: string | null; image?: string | null }; expires: string }>(
  session: S,
  token: { sub?: string; role?: unknown },
): S & { user: AppSessionUser } {
  const role = roleSchema.safeParse(token.role);
  const user: AppSessionUser = {
    id: token.sub ?? '',
    email: session.user?.email ?? null,
    name: session.user?.name ?? null,
    image: session.user?.image ?? null,
    role: role.success ? role.data : 'viewer',
  };
  return { ...session, user };
}

const sessionUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
  image: z.string().nullable().optional(),
  role: roleSchema,
});

/** auth() の戻り値から、検証したユーザーを取り出す（型拡張の代わり）。未ログイン・形が不正なら null。 */
export function getSessionUser(session: { user?: unknown } | null | undefined): AppSessionUser | null {
  const r = sessionUserSchema.safeParse(session?.user);
  if (!r.success) return null;
  return { id: r.data.id, email: r.data.email ?? null, name: r.data.name ?? null, image: r.data.image ?? null, role: r.data.role };
}

/** redirect コールバック: 同じオリジンか相対パスだけを許す（オープン リダイレクト対策）。 */
export function safeRedirect(url: string, baseUrl: string): string {
  if (url.startsWith('/') && !url.startsWith('//')) return `${baseUrl}${url}`;
  try {
    if (new URL(url).origin === new URL(baseUrl).origin) return url;
  } catch {
    /* 不正な URL は既定へ */
  }
  return baseUrl;
}

export interface AccessRules {
  /** ログインなしで見られるパス（前方一致。'/' は完全一致）。 */
  publicPaths: string[];
  /** ロールが要るパス（前方一致。長いものから判定）。 */
  roleRequired?: { prefix: string; role: AppRole }[];
}

export type AccessDecision = 'allow' | 'login' | 'forbidden';

const matchPrefix = (pathname: string, prefix: string) =>
  prefix === '/' ? pathname === '/' : pathname === prefix || pathname.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`);

/** パスとセッションから到達を判定する（proxy.ts の authorized コールバック用）。 */
export function decideAccess(pathname: string, user: AppSessionUser | null, rules: AccessRules): AccessDecision {
  if (rules.publicPaths.some((p) => matchPrefix(pathname, p))) return 'allow';
  if (!user) return 'login';
  const rule = [...(rules.roleRequired ?? [])].sort((a, b) => b.prefix.length - a.prefix.length).find((r) => matchPrefix(pathname, r.prefix));
  if (rule && !hasRole(user.role, rule.role)) return 'forbidden';
  return 'allow';
}

/** 環境変数からポリシーを作る（AUTH_ALLOWED_DOMAINS など）。 */
export function policyFromEnv(env: Record<string, string | undefined>): SignInPolicy {
  return {
    allowedDomains: parseList(env.AUTH_ALLOWED_DOMAINS),
    allowSubdomains: env.AUTH_ALLOW_SUBDOMAINS === 'true',
    allowAnyDomain: env.AUTH_ALLOW_ANY_DOMAIN === 'true',
    allowedTenantIds: parseList(env.AUTH_ALLOWED_TENANT_IDS),
    trustGitHubEmail: env.AUTH_TRUST_GITHUB_EMAIL === 'true',
    adminEmails: parseList(env.AUTH_ADMIN_EMAILS),
    entraRoleMap: { 'App.Admin': 'admin', 'App.Member': 'member', 'App.Viewer': 'viewer' },
  };
}
