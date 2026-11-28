/**
 * 使用例: プロジェクト直下の proxy.ts（Next.js 16。旧 middleware.ts から `mv middleware.ts proxy.ts` で改名し、関数名も proxy にする）。
 * セッション Cookie はログイン処理（Server Action や Route Handler）で jose の SignJWT を使って発行する:
 *   const token = await new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(user.id).setIssuedAt().setExpirationTime('7d').sign(key);
 *   (await cookies()).set('session', token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 7 });
 * ログイン ページでは safeCallbackUrl(searchParams.callbackUrl) で戻り先を絞ってから redirect する。
 */
import type { NextRequest } from 'next/server';
import { createAuthProxy, createJoseVerifier } from './authProxy';

const verifySession = createJoseVerifier({
  secret: process.env.SESSION_SECRET ?? '',
  issuer: process.env.SESSION_ISSUER, // 発行時に setIssuer した値と合わせる（未設定なら確認しない）
});
// 外部 IdP の ID トークンを Cookie に入れている場合:
// const verifySession = createJoseVerifier({ jwksUrl: process.env.OIDC_JWKS_URL!, issuer: process.env.OIDC_ISSUER, audience: process.env.OIDC_CLIENT_ID });

const authProxy = createAuthProxy({
  protectedPaths: ['/dashboard', '/settings', '/api/private'],
  publicPaths: ['/api/private/webhook'], // 署名で守る Webhook など、Cookie を持たない呼び出し
  verifySession,
});

export async function proxy(request: NextRequest) {
  // ほかの処理（next-intl の createMiddleware など）と組み合わせるなら、止める応答（リダイレクト・401）だけ先に返す:
  //   const auth = await authProxy(request);
  //   if (!auth.headers.get('x-middleware-next')) return auth;
  //   return intl(request); // この場合 x-user-id は下流へ渡らないので、下流で改めてセッションを確かめる
  return authProxy(request);
}

// matcher はビルド時に静的解析されるので、定数をここに直接書く（変数や再エクスポートは無視される）
export const config = {
  matcher: [
    // 静的ファイル・画像最適化・メタデータのファイルを除く全パス
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:png|jpg|jpeg|gif|svg|webp|ico|txt)$).*)',
  ],
};
