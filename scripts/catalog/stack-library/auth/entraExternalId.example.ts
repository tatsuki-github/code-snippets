/**
 * Entra External ID の組み込み例。
 *
 * A) サインイン（Next.js + Auth.js）: auth.ts の providers に足す。
 *      providers: [createEntraExternalIdProvider({ clientId, clientSecret, tenantId })]
 *    External ID のアプリ登録のリダイレクト URI: https://<ホスト>/api/auth/callback/entra-external-id
 *    環境変数: AUTH_ENTRA_EXTERNAL_ID_ID / AUTH_ENTRA_EXTERNAL_ID_SECRET / AUTH_ENTRA_EXTERNAL_ID_TENANT_ID
 *
 * B) API（Route Handler / Hono / Express）: フロント（SPA・モバイル）が MSAL で取った
 *    api://<API のクライアント ID>/<スコープ> のアクセス トークンを検証する。
 *    環境変数: ENTRA_TENANT_ID、ENTRA_API_CLIENT_ID（API のアプリ登録のクライアント ID）
 */
import { entraExternalIdProviderFromEnv } from './entraExternalIdProvider';
import { createEntraTokenVerifier, tokenErrorResponse } from './entraExternalId';

// --- auth.ts の providers に入れる（未設定なら入れない）---
export function providers() {
  const externalId = entraExternalIdProviderFromEnv();
  return externalId ? [externalId] : [];
}

// --- lib/entra.ts: 検証器は 1 つ作って使い回す（JWKS のキャッシュを共有）。環境変数は最初の要求で読む ---
let customer: ReturnType<typeof createEntraTokenVerifier> | undefined;
export function customerTokens() {
  const apiClientId = process.env.ENTRA_API_CLIENT_ID ?? '';
  return (customer ??= createEntraTokenVerifier({
    kind: 'external-id',
    tenantId: process.env.ENTRA_TENANT_ID ?? '',
    audience: [apiClientId, `api://${apiClientId}`],
  }));
}
// 社内向け API（Workforce テナント）なら kind: 'workforce'。v1 トークンも来るなら acceptV1Tokens: true。
let staff: ReturnType<typeof createEntraTokenVerifier> | undefined;
export function staffTokens() {
  return (staff ??= createEntraTokenVerifier({
    kind: 'workforce',
    tenantId: process.env.ENTRA_WORKFORCE_TENANT_ID ?? '',
    audience: `api://${process.env.ENTRA_WORKFORCE_API_CLIENT_ID ?? ''}`,
    allowedClientIds: (process.env.ENTRA_ALLOWED_CLIENT_IDS ?? '').split(',').filter(Boolean),
  }));
}

// --- app/api/orders/route.ts（GET は Orders.Read スコープ、または夜間バッチのアプリ ロール Orders.Read.All）---
export async function GET(req: Request): Promise<Response> {
  try {
    const claims = await customerTokens().verifyRequest(req, { scopes: ['Orders.Read'], roles: ['Orders.Read.All'] });
    // ユーザーの識別には oid を使う（メールや名前は変わる・重複しうる）
    return Response.json({ owner: claims.oid, orders: [] });
  } catch (e) {
    return tokenErrorResponse(e); // 401 / 403 と WWW-Authenticate。JWKS の取得失敗などは投げ直す → 500
  }
}

// --- Hono の場合 ---
// app.use('/api/*', async (c, next) => {
//   try { c.set('claims', await customerTokens().verifyRequest(c.req.raw, { scopes: ['Orders.Read'] })); }
//   catch (e) { return tokenErrorResponse(e); }
//   await next();
// });

// --- Express の場合（Authorization ヘッダーだけ渡す）---
// app.use(async (req, res, next) => {
//   try { req.claims = await staffTokens().verify(bearerToken(new Headers({ authorization: req.get('authorization') ?? '' }))); next(); }
//   catch (e) { if (e instanceof EntraTokenError) res.status(e.status).set('WWW-Authenticate', e.wwwAuthenticate).json({ error: e.code }); else next(e); }
// });
