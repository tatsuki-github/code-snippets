import { GarminClient, buildAuthorizeUrl, exchangeCode, generatePkce, parseCallback, parseWebhook, summarizeDaily, summarizeSleep, DAY } from './garminClient';

const cfg = { clientId: process.env.GARMIN_CLIENT_ID!, clientSecret: process.env.GARMIN_CLIENT_SECRET! }; // サーバー側だけで保持する
const redirectUri = 'https://example.com/garmin/callback'; // 開発者ポータルに登録した URL

// 1) 認可へ: state と verifier はセッションに保存しておく
const state = crypto.randomUUID();
const { verifier, challenge } = await generatePkce();
console.log(buildAuthorizeUrl({ clientId: cfg.clientId, redirectUri, state, codeChallenge: challenge }));

// 2) コールバックでトークンへ交換し、保存する
const { code } = parseCallback('/garmin/callback?code=abc&state=' + state, state);
const tokens = await exchangeCode({ ...cfg, code, codeVerifier: verifier, redirectUri });

// 3) 取得（失効前に自動更新。onTokens で保存し直す）。区間は 24 時間ずつ自動で分割される
const garmin = new GarminClient({ ...cfg, tokens, onTokens: async (t) => { /* DB を更新 */ void t; } });
const end = Math.floor(Date.now() / 1000);
console.log((await garmin.fetchRange('dailies', end - 3 * DAY, end)).map(summarizeDaily));
console.log((await garmin.fetchRange('sleeps', end - 3 * DAY, end)).map(summarizeSleep));
await garmin.backfill('dailies', end - 60 * DAY, end); // 過去分の再配信を依頼（結果は Webhook で届く）

// 4) Webhook: すぐ 200 を返し、本文は parseWebhook で 1 件ずつに展開して処理する
export const onWebhook = (body: unknown) => parseWebhook(body).map((i) => ({ type: i.type, userId: i.userId }));
