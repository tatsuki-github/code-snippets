import { StravaClient, buildAuthorizeUrl, parseCallback, exchangeCode, webhookChallenge, parseWebhookEvent, formatDuration, paceMinPerKm, metersToKm, decodePolyline } from './stravaClient';

const clientId = process.env.STRAVA_CLIENT_ID!;
const clientSecret = process.env.STRAVA_CLIENT_SECRET!; // サーバー側だけで保持する

// 1) ユーザーを Strava の認可画面へ（state はセッションに保存しておく）
const state = crypto.randomUUID();
console.log(buildAuthorizeUrl({ clientId, redirectUri: 'https://example.com/strava/callback', scopes: ['read', 'activity:read_all'], state }));

// 2) コールバックで code を受け取り、トークンへ交換して保存する
async function onCallback(url: string) {
  const { code, scope } = parseCallback(url, state, ['activity:read_all']); // 許可されなかったスコープがあれば例外
  const tokens = await exchangeCode({ clientId, clientSecret, code, scope });
  return tokens; // DB へ保存
}

// 3) API を呼ぶ。失効前に自動で更新し、新しいトークンは onTokens で保存する
async function sync(saved: Awaited<ReturnType<typeof onCallback>>) {
  const strava = new StravaClient({ clientId, clientSecret, tokens: saved, onTokens: async (t) => { /* DB を更新 */ void t; } });
  const since = Math.floor(Date.now() / 1000) - 30 * 86400;
  for await (const a of strava.iterateActivities({ after: since })) {
    console.log(a.name, metersToKm(a.distance), 'km', formatDuration(a.moving_time), paceMinPerKm(a.average_speed ?? 0), '/km');
    if (a.map?.summary_polyline) console.log(decodePolyline(a.map.summary_polyline).length, '点');
  }
  console.log(strava.lastRateLimit); // { limit: [200, 2000], usage: [3, 40] }
}

// 4) Webhook: GET は購読の検証、POST は 2 秒以内に 200 を返してから処理する
export const handleGet = (q: URLSearchParams) => webhookChallenge(q, process.env.STRAVA_VERIFY_TOKEN!); // null なら 403
export const handlePost = (body: unknown) => parseWebhookEvent(body, Number(process.env.STRAVA_SUBSCRIPTION_ID));
void sync;
