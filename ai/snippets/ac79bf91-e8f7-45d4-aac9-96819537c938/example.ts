import { buildAuthorizeUrl, buildTokenRequestBody, createPkcePair, parseCallback, randomUrlSafe } from './oauthPkce';

// 1) ログイン開始: state と verifier をサーバー側セッション（HttpOnly Cookie など）へ保存してリダイレクト
const state = randomUrlSafe();
const pkce = await createPkcePair();
const url = buildAuthorizeUrl({
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  clientId: 'CLIENT_ID',
  redirectUri: 'https://app.example.com/auth/callback',
  scope: ['openid', 'email', 'profile'],
  state,
  codeChallenge: pkce.challenge,
});
console.log(url);

// 2) コールバック: state を検証して code を取り出し、トークンエンドポイントへ POST
const code = parseCallback(`https://app.example.com/auth/callback?code=abc&state=${state}`, state);
const body = buildTokenRequestBody({ code, redirectUri: 'https://app.example.com/auth/callback', clientId: 'CLIENT_ID', codeVerifier: pkce.verifier });
console.log(body.toString());
