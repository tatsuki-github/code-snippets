/** OAuth 2.0 認可コードフロー + PKCE（RFC 7636）の補助。Google / LINE / Microsoft などの OIDC 連携の共通部分。 */
const b64u = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

/** URL セーフなランダム文字列（state / nonce / code_verifier 用）。 */
export function randomUrlSafe(byteLength = 32): string {
  return b64u(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export async function createPkcePair(): Promise<{ verifier: string; challenge: string; method: 'S256' }> {
  const verifier = randomUrlSafe(32); // 43 文字
  return { verifier, challenge: await pkceChallenge(verifier), method: 'S256' };
}
export async function pkceChallenge(verifier: string): Promise<string> {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) throw new RangeError('code_verifier must be 43-128 unreserved characters');
  return b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export type AuthorizeParams = { authorizeUrl: string; clientId: string; redirectUri: string; scope: string[]; state: string; codeChallenge: string; nonce?: string; extra?: Record<string, string> };
export function buildAuthorizeUrl(p: AuthorizeParams): string {
  const u = new URL(p.authorizeUrl);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', p.clientId);
  u.searchParams.set('redirect_uri', p.redirectUri);
  u.searchParams.set('scope', p.scope.join(' '));
  u.searchParams.set('state', p.state);
  u.searchParams.set('code_challenge', p.codeChallenge);
  u.searchParams.set('code_challenge_method', 'S256');
  if (p.nonce) u.searchParams.set('nonce', p.nonce);
  for (const [k, v] of Object.entries(p.extra ?? {})) u.searchParams.set(k, v);
  return u.toString();
}

/** state を定数時間で比較する（CSRF 対策）。 */
export function stateMatches(expected: string | undefined, actual: string | null | undefined): boolean {
  if (!expected || !actual || expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return diff === 0;
}

export class OAuthCallbackError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
    this.name = 'OAuthCallbackError';
  }
}
/** コールバック URL を検証して認可コードを返す。error 応答・state 不一致・code 欠落は例外。 */
export function parseCallback(callbackUrl: string, expectedState: string | undefined): string {
  const q = new URL(callbackUrl, 'http://localhost').searchParams;
  const err = q.get('error');
  if (err) throw new OAuthCallbackError(err, q.get('error_description') ?? err);
  if (!stateMatches(expectedState, q.get('state'))) throw new OAuthCallbackError('invalid_state', 'state mismatch');
  const code = q.get('code');
  if (!code) throw new OAuthCallbackError('missing_code', 'authorization code is missing');
  return code;
}

export function buildTokenRequestBody(p: { code: string; redirectUri: string; clientId: string; codeVerifier: string; clientSecret?: string }): URLSearchParams {
  const body = new URLSearchParams({ grant_type: 'authorization_code', code: p.code, redirect_uri: p.redirectUri, client_id: p.clientId, code_verifier: p.codeVerifier });
  if (p.clientSecret) body.set('client_secret', p.clientSecret);
  return body;
}
