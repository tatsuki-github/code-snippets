/**
 * SAML / OAuth 成功後のフロントリダイレクト URL（セッション ID は HttpOnly Cookie のみで渡すため、クエリに `sid` を含めない）。
 */

function normalizeFrontendOrigin(frontendOrigin: string): string {
  const t = frontendOrigin.trim().replace(/\/+$/, '');
  return t || 'http://localhost:10000';
}

/**
 * SAML ログイン成功後の絶対 URL。`savedReturnTo` があればその URL にクエリを付与、なければ `frontendOrigin` のルートへ。
 */
export function buildSamlSuccessRedirectUrl(params: {
  savedReturnTo: string | null;
  frontendOrigin: string;
}): string {
  const base = normalizeFrontendOrigin(params.frontendOrigin);
  const u = params.savedReturnTo?.trim()
    ? new URL(params.savedReturnTo.trim())
    : new URL('/', `${base}/`);
  u.searchParams.delete('sid');
  u.searchParams.set('saml_auth', 'success');
  return u.href;
}

/** Entra OAuth（authorization code）完了後のフロント URL。メール等は `/api/auth/me` に委ねる。 */
export function buildOAuthSuccessRedirectUrl(frontendOrigin: string): string {
  const base = normalizeFrontendOrigin(frontendOrigin);
  const u = new URL('/', `${base}/`);
  u.searchParams.delete('sid');
  u.searchParams.set('oauth_auth', 'success');
  return u.href;
}
