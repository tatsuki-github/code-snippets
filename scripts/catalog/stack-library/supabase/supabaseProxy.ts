/**
 * Next.js 16 の proxy.ts（旧 middleware.ts）で、要求ごとに Supabase のセッションを更新し、保護パスを守る。
 * - 期限の近いアクセストークンをここで更新し、新しい Cookie を「要求」（後続の Server Components が読む）と
 *   「応答」（ブラウザーが保存する）の両方に書く。@supabase/ssr が渡すキャッシュ禁止ヘッダーも応答に付ける
 *   （CDN が他人のセッション Cookie をキャッシュして配るのを防ぐ）。
 * - createServerClient と getClaims() の間に別の処理を挟まない（更新の取りこぼしで、ランダムにログアウトされる）。
 * - 保護パスで未ログインならログイン画面へ（?next= に元のパス）。ログイン済みでログイン画面に来たら戻り先へ。
 * - proxy は画面遷移の入口の確認にすぎない。Server Actions・Route Handlers・RLS でも必ず権限を確かめる。
 * proxy.ts の置き方は使用例（supabaseClients.example.ts）を参照。proxy は Node.js ランタイムで動く。
 */
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { readSupabasePublicEnv, safeNextPath } from './supabaseClients';

export interface UpdateSessionOptions {
  /** ログインが必要なパスの接頭辞（例: ['/dashboard', '/settings']）。'/dashboard' は '/dashboard-x' には一致しない。 */
  protectedPaths?: string[];
  /** ログイン画面のパス（既定 '/login'）。 */
  loginPath?: string;
  /** ログイン済みなら入らなくてよいパス（既定は loginPath と '/signup'）。 */
  guestOnlyPaths?: string[];
  /** ログイン済みでゲスト用パスに来たときの戻り先（既定 '/'）。 */
  afterLoginPath?: string;
  /** テスト・計測用に fetch を差し替える。 */
  fetch?: typeof fetch;
}

export function matchesPath(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p.endsWith('/') ? p : `${p}/`));
}

export async function updateSession(request: NextRequest, options: UpdateSessionOptions = {}): Promise<NextResponse> {
  const { protectedPaths = [], loginPath = '/login', afterLoginPath = '/' } = options;
  const guestOnlyPaths = options.guestOnlyPaths ?? [loginPath, '/signup'];
  const { url, publishableKey } = readSupabasePublicEnv();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, publishableKey, {
    ...(options.fetch ? { global: { fetch: options.fetch } } : {}),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options: o } of cookiesToSet) response.cookies.set(name, value, o);
        for (const [k, v] of Object.entries(headers)) response.headers.set(k, v);
      },
    },
  });

  // ここで何も挟まずに検証する（トークンの更新もここで起きる）
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);
  const { pathname, search } = request.nextUrl;

  const redirectWithCookies = (to: string) => {
    const target = new URL(to, request.nextUrl.origin);
    const redirect = NextResponse.redirect(target);
    // 更新・削除した認証 Cookie とキャッシュ禁止ヘッダーを引き継ぐ
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    for (const h of ['cache-control', 'expires', 'pragma']) {
      const v = response.headers.get(h);
      if (v) redirect.headers.set(h, v);
    }
    return redirect;
  };

  if (!signedIn && matchesPath(pathname, protectedPaths)) {
    const next = safeNextPath(`${pathname}${search}`, '/');
    return redirectWithCookies(`${loginPath}?next=${encodeURIComponent(next)}`);
  }
  if (signedIn && matchesPath(pathname, guestOnlyPaths)) {
    return redirectWithCookies(safeNextPath(request.nextUrl.searchParams.get('next'), afterLoginPath));
  }
  return response;
}
