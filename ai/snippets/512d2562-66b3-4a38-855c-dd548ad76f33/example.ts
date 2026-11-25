import { discover, JwksCache, JwtError, verifyJwt } from './jwksVerify';

// 起動時に 1 回: IdP の設定を読む（Entra ID なら https://login.microsoftonline.com/<tenant>/v2.0）
const issuer = 'https://accounts.google.com';
const { jwksUri } = await discover(issuer);
const jwks = new JwksCache(jwksUri, { maxAgeMs: 6 * 3600_000, minRefetchMs: 60_000 });

// ログインのコールバック: 認可コードと交換した id_token を検証する
export async function onCallback(idToken: string, savedNonce: string) {
  try {
    const { claims } = await verifyJwt(idToken, jwks, {
      algorithms: ['RS256'], // IdP が使うものだけ
      issuer,
      audience: process.env.GOOGLE_CLIENT_ID!,
      nonce: savedNonce, // ログイン開始時にセッションへ保存した値
      requiredClaims: ['sub', 'email'],
    });
    return { userId: claims.sub!, email: String(claims.email) };
  } catch (e) {
    if (e instanceof JwtError) console.warn('id_token を拒否', e.code, e.message); // 理由はログだけに出し、利用者には一律の文言
    throw new Error('ログインできませんでした');
  }
}
