/**
 * proxy.ts（Next.js 16 で middleware から改名）でのログイン保護。
 * - 保護するパスを前方一致（境界つき: '/dashboard' は '/dashboard/x' に効き '/dashboards' には効かない）で判定する。publicPaths が優先。
 * - セッション Cookie の検証は差し替え可能な関数（verifySession）。jose で JWT を検証する createJoseVerifier を同梱（HS256 の共有鍵 / JWKS）。
 * - 未ログイン: ページは /login?callbackUrl=<元のパス+クエリ> へリダイレクト、API（apiPrefix 配下）は 401 の JSON。
 * - 検証に失敗した Cookie は消す。ログイン済みで /login を開いたら callbackUrl（サイト内だけ）か '/' へ戻す。
 * - 下流（Server Components / Route Handlers）へ利用者 ID をリクエスト ヘッダー（既定 x-user-id）で渡す。外から送られた同名ヘッダーは必ず消す。
 *
 * 置き場所: プロジェクト直下（または src/）の proxy.ts。config.matcher はビルド時に静的解析されるので proxy.ts に直接書く（再エクスポートしない）:
 *   import { createAuthProxy, createJoseVerifier } from '@/lib/auth-proxy';
 *   export const proxy = createAuthProxy({ protectedPaths: ['/dashboard', '/api/private'], verifySession: createJoseVerifier({ secret: process.env.SESSION_SECRET! }) });
 *   export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:png|jpg|svg|webp|ico)$).*)'] };
 * 注意:
 * - proxy は Node.js ランタイム固定（runtime の指定は不可）。edge が必要なら旧 middleware.ts のままにする。
 * - proxy の判定は「楽観的な」入口の確認にすぎない。matcher の変更や Server Action の移動で保護が外れることがあるので、
 *   データを返す Server Component / Route Handler / Server Action の中でも必ずセッションと権限を確かめる。
 * - proxy では DB を引かない（全リクエストで走るため遅くなる）。署名つきトークンの検証だけにする。
 */
import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';
import { NextResponse, type NextRequest } from 'next/server';

export type Session = { userId: string; claims: JWTPayload };
/** トークンを検証し、正しければ Session、そうでなければ null を返す（例外は投げない）。 */
export type VerifySession = (token: string) => Promise<Session | null>;

export type JoseVerifierOptions = {
  /** HS256 の共有鍵（32 バイト以上）。jwksUrl と排他。 */
  secret?: string;
  /** 外部 IdP の JWKS（https://…/.well-known/jwks.json）。 */
  jwksUrl?: string;
  issuer?: string;
  audience?: string;
  /** 既定は secret なら ['HS256']、JWKS なら ['RS256', 'ES256']。'none' は受け付けない。 */
  algorithms?: string[];
  /** 時計のずれの許容（秒、既定 5）。 */
  clockToleranceSec?: number;
};

/** jose で JWT のセッション Cookie を検証する関数を作る。期限切れ・署名違い・iss/aud 違いは null。 */
export function createJoseVerifier(opts: JoseVerifierOptions): VerifySession {
  if (!!opts.secret === !!opts.jwksUrl) throw new Error('secret と jwksUrl のどちらか一方を指定してください');
  let key: Uint8Array | JWTVerifyGetKey;
  if (opts.secret) {
    key = new TextEncoder().encode(opts.secret);
    if (key.byteLength < 32) throw new Error('secret は 32 バイト以上にしてください（openssl rand -base64 32 など）');
  } else {
    key = createRemoteJWKSet(new URL(opts.jwksUrl!)); // 鍵はキャッシュされ、kid が変わると取り直す
  }
  const algorithms = opts.algorithms ?? (opts.secret ? ['HS256'] : ['RS256', 'ES256']);
  return async (token) => {
    try {
      const options = { algorithms, issuer: opts.issuer, audience: opts.audience, clockTolerance: opts.clockToleranceSec ?? 5, requiredClaims: ['sub', 'exp'] };
      const { payload } = typeof key === 'function' ? await jwtVerify(token, key, options) : await jwtVerify(token, key, options);
      return payload.sub ? { userId: payload.sub, claims: payload } : null;
    } catch {
      return null;
    }
  };
}

/** パスが prefixes のどれかに境界つきで前方一致するか。'/' は全体。末尾の '/*' は付けても付けなくても同じ。 */
export function matchesPath(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some((raw) => {
    const p = raw.replace(/\/\*$/, '').replace(/\/+$/, '') || '/';
    return p === '/' || pathname === p || pathname.startsWith(`${p}/`);
  });
}

/** callbackUrl をサイト内のパスだけに絞る（'//evil.example' や 'https://…' や '/\\evil' はオープンリダイレクトになる）。 */
export function safeCallbackUrl(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\') || /[\u0000-\u001f]/.test(value)) return fallback;
  try {
    const u = new URL(value, 'http://localhost');
    return u.origin === 'http://localhost' ? `${u.pathname}${u.search}${u.hash}` : fallback;
  } catch {
    return fallback;
  }
}

export type AuthProxyOptions = {
  /** ログインが必要なパスの接頭辞（例: ['/dashboard', '/settings', '/api/private']）。 */
  protectedPaths: readonly string[];
  /** 保護の対象から外すパス（protectedPaths より優先。例: ['/api/private/webhook']）。 */
  publicPaths?: readonly string[];
  verifySession: VerifySession;
  cookieName?: string;
  loginPath?: string;
  /** この接頭辞のパスはリダイレクトせず 401 の JSON を返す（既定 '/api'）。 */
  apiPrefix?: string;
  /** Authorization: Bearer <token> も受け付ける（API をアプリ以外から呼ぶとき）。既定 false。 */
  allowBearer?: boolean;
  /** 下流に渡す利用者 ID のヘッダー名（既定 x-user-id）。null で渡さない。 */
  userHeader?: string | null;
  /** ログイン済みなら callbackUrl へ戻すパス（既定 [loginPath]）。 */
  redirectIfAuthenticated?: readonly string[];
};

/** proxy 関数を作る。戻り値をそのまま `export const proxy = …` にする。 */
export function createAuthProxy(opts: AuthProxyOptions): (req: NextRequest) => Promise<NextResponse> {
  const cookieName = opts.cookieName ?? 'session';
  const loginPath = opts.loginPath ?? '/login';
  const apiPrefix = opts.apiPrefix ?? '/api';
  const userHeader = opts.userHeader === undefined ? 'x-user-id' : opts.userHeader;
  const guestOnly = opts.redirectIfAuthenticated ?? [loginPath];

  return async (req) => {
    const { pathname, search } = req.nextUrl;
    const fromCookie = req.cookies.get(cookieName)?.value;
    const bearer = opts.allowBearer ? /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] : undefined;
    const token = fromCookie || bearer;
    const session = token ? await opts.verifySession(token) : null;

    // 外から送られた利用者 ID のヘッダーを信用しない（偽装対策）。正しいセッションがあるときだけ付け直す
    const headers = new Headers(req.headers);
    if (userHeader) {
      headers.delete(userHeader);
      if (session) headers.set(userHeader, session.userId);
    }
    const dropBadCookie = (res: NextResponse) => {
      if (fromCookie && !session) res.cookies.delete(cookieName);
      return res;
    };

    if (session && matchesPath(pathname, guestOnly)) {
      return NextResponse.redirect(new URL(safeCallbackUrl(req.nextUrl.searchParams.get('callbackUrl')), req.url));
    }

    const isProtected = matchesPath(pathname, opts.protectedPaths) && !matchesPath(pathname, opts.publicPaths ?? []);
    if (isProtected && !session) {
      if (matchesPath(pathname, [apiPrefix])) {
        const res = NextResponse.json({ error: 'unauthorized', message: 'ログインが必要です' }, { status: 401, headers: { 'cache-control': 'no-store', ...(opts.allowBearer ? { 'www-authenticate': 'Bearer' } : {}) } });
        return dropBadCookie(res);
      }
      const login = new URL(loginPath, req.url);
      login.searchParams.set('callbackUrl', `${pathname}${search}`);
      return dropBadCookie(NextResponse.redirect(login));
    }
    return dropBadCookie(NextResponse.next({ request: { headers } }));
  };
}
