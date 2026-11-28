/**
 * Auth.js v5（next-auth 5 beta）の auth.ts 相当。NextAuth({...}) から handlers / auth / signIn / signOut を export する。
 * - プロバイダー: GitHub・Google・Microsoft Entra ID（環境変数があるものだけ有効にする）。
 * - セッション: JWT（DB なし）。callbacks で role を token と session.user に載せる（判定は ./authjsPolicy の純粋な関数）。
 * - サインインを許すドメインの制限（AUTH_ALLOWED_DOMAINS）。Entra はテナント（AUTH_ALLOWED_TENANT_IDS）も絞れる。
 * - 秘密情報は環境変数: AUTH_SECRET（npx auth secret で作る）、AUTH_GITHUB_ID / AUTH_GITHUB_SECRET、AUTH_GOOGLE_ID / AUTH_GOOGLE_SECRET、
 *   AUTH_MICROSOFT_ENTRA_ID_ID / AUTH_MICROSOFT_ENTRA_ID_SECRET / AUTH_MICROSOFT_ENTRA_ID_ISSUER（https://login.microsoftonline.com/<テナントID>/v2.0）。
 * 置き方: プロジェクト直下の auth.ts にこのファイルを置く（または `export { handlers, auth, signIn, signOut } from './authjsConfig'`）。
 * 注意: 既存の「JWT の署名・検証」「パスワードのハッシュ」の自作スニペットとは別物で、OAuth / OIDC のサインインを製品（Auth.js）に任せる。
 * Next.js 16 の proxy.ts は Node.js ランタイムなので、Edge 用に設定を分ける（auth.config.ts）必要はない。
 */
import NextAuth, { type NextAuthConfig } from 'next-auth';
import GitHub from 'next-auth/providers/github';
import Google from 'next-auth/providers/google';
import MicrosoftEntraID from 'next-auth/providers/microsoft-entra-id';
import type { Provider } from 'next-auth/providers';
import { z } from 'zod';
import {
  type AccessRules,
  type AppRole,
  type AppSessionUser,
  type SignInPolicy,
  decideAccess,
  decideSignIn,
  getSessionUser,
  hasRole,
  jwtWithRole,
  policyFromEnv,
  safeRedirect,
  sessionWithRole,
} from './authjsPolicy';

const envSchema = z.object({
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET は 32 文字以上（npx auth secret で生成）'),
  AUTH_GITHUB_ID: z.string().optional(),
  AUTH_GITHUB_SECRET: z.string().optional(),
  AUTH_GOOGLE_ID: z.string().optional(),
  AUTH_GOOGLE_SECRET: z.string().optional(),
  AUTH_MICROSOFT_ENTRA_ID_ID: z.string().optional(),
  AUTH_MICROSOFT_ENTRA_ID_SECRET: z.string().optional(),
  AUTH_MICROSOFT_ENTRA_ID_ISSUER: z.string().url().optional(),
  /** セッションの有効期間（秒）。既定 8 時間（業務システム向け。Auth.js の既定は 30 日）。 */
  AUTH_SESSION_MAX_AGE: z.coerce.number().int().positive().optional(),
});

/** 到達ルール（案件に合わせて変える）。 */
export const ACCESS_RULES: AccessRules = {
  publicPaths: ['/', '/login', '/api/auth', '/api/health'],
  roleRequired: [{ prefix: '/admin', role: 'admin' }, { prefix: '/api/admin', role: 'admin' }],
};

function providersFromEnv(env: z.infer<typeof envSchema>): Provider[] {
  const list: Provider[] = [];
  if (env.AUTH_GITHUB_ID && env.AUTH_GITHUB_SECRET) list.push(GitHub({ clientId: env.AUTH_GITHUB_ID, clientSecret: env.AUTH_GITHUB_SECRET }));
  if (env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET) {
    // prompt=select_account: 複数の Google アカウントを持つ人が、意図しないアカウントで入るのを防ぐ
    list.push(Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET, authorization: { params: { prompt: 'select_account' } } }));
  }
  if (env.AUTH_MICROSOFT_ENTRA_ID_ID && env.AUTH_MICROSOFT_ENTRA_ID_SECRET) {
    if (!env.AUTH_MICROSOFT_ENTRA_ID_ISSUER) throw new Error('AUTH_MICROSOFT_ENTRA_ID_ISSUER（https://login.microsoftonline.com/<テナントID>/v2.0）を設定してください（common のままにしない）');
    list.push(MicrosoftEntraID({ clientId: env.AUTH_MICROSOFT_ENTRA_ID_ID, clientSecret: env.AUTH_MICROSOFT_ENTRA_ID_SECRET, issuer: env.AUTH_MICROSOFT_ENTRA_ID_ISSUER }));
  }
  if (!list.length) throw new Error('サインインのプロバイダーが 1 つも設定されていません（AUTH_GITHUB_ID などを設定）');
  return list;
}

/** 設定を作る（テストや別の構成から使えるように関数にしておく）。 */
export function createAuthConfig(rawEnv: Record<string, string | undefined> = process.env, policy: SignInPolicy = policyFromEnv(rawEnv)): NextAuthConfig {
  const env = envSchema.parse(rawEnv);
  if (!policy.allowAnyDomain && policy.allowedDomains.length === 0) {
    throw new Error('AUTH_ALLOWED_DOMAINS が空です。公開サービスなら AUTH_ALLOW_ANY_DOMAIN=true を明示してください');
  }
  return {
    secret: env.AUTH_SECRET,
    providers: providersFromEnv(env),
    session: { strategy: 'jwt', maxAge: env.AUTH_SESSION_MAX_AGE ?? 8 * 60 * 60 },
    pages: { signIn: '/login', error: '/login' },
    callbacks: {
      signIn({ user, account, profile }) {
        const d = decideSignIn({ user, account, profile }, policy);
        if (!d.ok) console.warn('[auth] サインインを拒否', { provider: account?.provider, reason: d.reason });
        // false を返すと /login?error=AccessDenied に戻る（理由は画面に出さない）
        return d.ok;
      },
      jwt({ token, account, profile, user }) {
        return jwtWithRole({ token, account, profile, user }, policy);
      },
      session({ session, token }) {
        return sessionWithRole(session, token);
      },
      redirect({ url, baseUrl }) {
        return safeRedirect(url, baseUrl);
      },
      /** proxy.ts で auth を使うときの到達判定。false でサインイン画面へ、Response を返せばそれを使う。 */
      authorized({ auth, request }) {
        const decision = decideAccess(request.nextUrl.pathname, getSessionUser(auth), ACCESS_RULES);
        if (decision === 'allow') return true;
        const isApi = request.nextUrl.pathname.startsWith('/api/');
        if (decision === 'login') return isApi ? Response.json({ error: 'unauthorized' }, { status: 401 }) : false;
        return isApi ? Response.json({ error: 'forbidden' }, { status: 403 }) : Response.redirect(new URL('/403', request.nextUrl));
      },
    },
  };
}

// 設定は最初の要求で作る（ビルド時に環境変数がなくても落ちない）
export const { handlers, auth, signIn, signOut } = NextAuth(() => createAuthConfig());

/** 権限エラー（Route Handler / Server Action で投げ、境界で 401 / 403 にする）。 */
export class AuthzError extends Error {
  constructor(readonly status: 401 | 403, message = status === 401 ? 'ログインが必要です' : '権限がありません') {
    super(message);
    this.name = 'AuthzError';
  }
}

/** ログイン中のユーザーを返す。未ログインなら AuthzError(401)。Server Component / Server Action / Route Handler で使う。 */
export async function requireUser(): Promise<AppSessionUser> {
  const user = getSessionUser(await auth());
  if (!user) throw new AuthzError(401);
  return user;
}

/** role 以上のユーザーを返す。足りなければ AuthzError(403)。 */
export async function requireRole(role: AppRole): Promise<AppSessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, role)) throw new AuthzError(403);
  return user;
}

/** Route Handler の本体を包み、AuthzError を JSON の 401 / 403 にする。 */
export function withRole<C>(role: AppRole, handler: (req: Request, user: AppSessionUser, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      return await handler(req, await requireRole(role), ctx);
    } catch (e) {
      if (e instanceof AuthzError) return Response.json({ error: e.status === 401 ? 'unauthorized' : 'forbidden' }, { status: e.status });
      throw e;
    }
  };
}
