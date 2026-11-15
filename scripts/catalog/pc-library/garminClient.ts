/**
 * Garmin Connect Developer Program（Health / Activity API）のクライアント（fetch だけ・依存なし）。
 * OAuth 2.0 + PKCE、トークンの自動更新、24 時間ずつの区間取得、バックフィル、Webhook（push / ping）、要約を備える。
 * ※ Garmin の API は開発者プログラムへの申請・承認が必要で、公開されていない。エンドポイントや項目名は承認後の
 *   公式ドキュメントで必ず照合すること（URL は設定で差し替えられる）。client_secret・トークンはサーバー側だけで扱う。
 */
export const GARMIN_AUTHORIZE_URL = 'https://connect.garmin.com/oauth2Confirm';
export const GARMIN_TOKEN_URL = 'https://diauth.garmin.com/di-oauth2-service/oauth/token';
export const GARMIN_API_BASE = 'https://apis.garmin.com/wellness-api/rest';

export type GarminSummaryType = 'dailies' | 'sleeps' | 'activities' | 'activityDetails' | 'epochs' | 'stressDetails' | 'bodyComps' | 'userMetrics' | 'pulseOx' | 'respiration' | 'hrv' | 'healthSnapshot' | 'moveIQ' | 'manuallyUpdatedActivities';

export interface GarminTokens { accessToken: string; refreshToken: string; /** 失効時刻（UNIX 秒） */ expiresAt: number; refreshExpiresAt?: number; scope?: string }

export class GarminError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown) { super(message); this.name = 'GarminError'; }
  get isRateLimited() { return this.status === 429; }
}

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** PKCE の code_verifier（43 文字）と S256 の code_challenge。verifier は認可の間だけセッションに保存する。 */
export async function generatePkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  return { verifier, challenge };
}

export function buildAuthorizeUrl(o: { clientId: string; redirectUri: string; state: string; codeChallenge: string; authorizeUrl?: string }): string {
  if (!o.state) throw new Error('state（CSRF 対策の乱数）は必須です');
  const u = new URL(o.authorizeUrl ?? GARMIN_AUTHORIZE_URL);
  u.searchParams.set('client_id', o.clientId);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('state', o.state);
  u.searchParams.set('redirect_uri', o.redirectUri);
  u.searchParams.set('code_challenge', o.codeChallenge);
  u.searchParams.set('code_challenge_method', 'S256');
  return u.toString();
}

export function parseCallback(url: string | URL, expectedState: string): { code: string } {
  const p = new URL(url, 'http://localhost').searchParams;
  if (p.get('error')) throw new Error(`Garmin の認可が拒否されました: ${p.get('error')}`);
  if (p.get('state') !== expectedState) throw new Error('state が一致しません（CSRF の可能性）');
  const code = p.get('code');
  if (!code) throw new Error('code がありません');
  return { code };
}

type Fetch = typeof fetch;
interface TokenResponse { access_token: string; refresh_token: string; expires_in: number; refresh_token_expires_in?: number; scope?: string }

async function tokenRequest(f: Fetch, url: string, body: Record<string, string>, nowSec: number): Promise<GarminTokens> {
  const res = await f(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const j = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!res.ok || !j?.access_token) throw new GarminError(`トークンの取得に失敗しました (${res.status})`, res.status, j);
  return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresAt: nowSec + j.expires_in, refreshExpiresAt: j.refresh_token_expires_in ? nowSec + j.refresh_token_expires_in : undefined, scope: j.scope };
}

export interface GarminAppConfig { clientId: string; clientSecret: string; tokenUrl?: string; fetch?: Fetch; now?: () => number }
const nowSec = (c: { now?: () => number }) => Math.floor((c.now?.() ?? Date.now()) / 1000);

export const exchangeCode = (c: GarminAppConfig & { code: string; codeVerifier: string; redirectUri: string }) =>
  tokenRequest(c.fetch ?? fetch, c.tokenUrl ?? GARMIN_TOKEN_URL, { grant_type: 'authorization_code', client_id: c.clientId, client_secret: c.clientSecret, code: c.code, code_verifier: c.codeVerifier, redirect_uri: c.redirectUri }, nowSec(c));
export const refreshTokens = (c: GarminAppConfig & { refreshToken: string }) =>
  tokenRequest(c.fetch ?? fetch, c.tokenUrl ?? GARMIN_TOKEN_URL, { grant_type: 'refresh_token', client_id: c.clientId, client_secret: c.clientSecret, refresh_token: c.refreshToken }, nowSec(c));

export const DAY = 86400;
/** [start, end) を最大 maxSec 秒ずつの区間に分ける（Garmin の取得 API は 1 回 24 時間まで）。 */
export function splitRange(startSec: number, endSec: number, maxSec = DAY): [number, number][] {
  if (!(endSec > startSec)) throw new RangeError('end は start より後にしてください');
  const out: [number, number][] = [];
  for (let s = startSec; s < endSec; s += maxSec) out.push([s, Math.min(s + maxSec, endSec)]);
  return out;
}

export interface GarminClientOptions extends GarminAppConfig {
  tokens: GarminTokens;
  /** 更新されたら保存する。失敗したら例外（新しいトークンは採用しない）。 */
  onTokens?: (t: GarminTokens) => void | Promise<void>;
  apiBase?: string;
  refreshMarginSec?: number;
  /** 429 のときの再試行回数（Retry-After 秒に従う。既定 2）。 */
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

export class GarminClient {
  private tokens: GarminTokens;
  private refreshing: Promise<GarminTokens> | null = null;
  private readonly f: Fetch;
  constructor(private readonly o: GarminClientOptions) { this.tokens = { ...o.tokens }; this.f = o.fetch ?? fetch; }
  get currentTokens(): GarminTokens { return { ...this.tokens }; }

  async accessToken(): Promise<string> {
    if (this.tokens.expiresAt - nowSec(this.o) > (this.o.refreshMarginSec ?? 60)) return this.tokens.accessToken;
    return (await this.refresh()).accessToken;
  }
  async refresh(): Promise<GarminTokens> {
    this.refreshing ??= (async () => {
      try {
        const t = await refreshTokens({ ...this.o, fetch: this.f, refreshToken: this.tokens.refreshToken });
        await this.o.onTokens?.(t);
        this.tokens = t;
        return t;
      } finally { this.refreshing = null; }
    })();
    return this.refreshing;
  }

  async request<T>(path: string, init: { method?: string; query?: Record<string, string | number | undefined> } = {}): Promise<T> {
    const url = new URL((this.o.apiBase ?? GARMIN_API_BASE) + path);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const res = await this.f(url, { method: init.method ?? 'GET', headers: { authorization: `Bearer ${await this.accessToken()}` } });
      if (res.status === 401 && !refreshed) { refreshed = true; await this.refresh(); continue; }
      if (res.status === 429 && attempt < (this.o.maxRetries ?? 2)) {
        const ra = Number(res.headers.get('retry-after'));
        await (this.o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(Math.min(Number.isFinite(ra) && ra >= 0 ? ra * 1000 : 2 ** attempt * 1000, 60_000));
        continue;
      }
      const text = await res.text();
      const body = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
      if (!res.ok) throw new GarminError(`Garmin API エラー ${res.status} ${init.method ?? 'GET'} ${path}`, res.status, body);
      return body as T;
    }
  }

  /** Garmin 側のユーザー ID（Webhook の userId と突き合わせる）。 */
  async getUserId(): Promise<string> { return (await this.request<{ userId: string }>('/user/id')).userId; }
  getPermissions() { return this.request<string[]>('/user/permissions'); }
  /** ユーザーの連携を解除する（以降このトークンは使えない）。 */
  deregister() { return this.request<null>('/user/registration', { method: 'DELETE' }); }

  /** 期間内の要約を、24 時間ずつ順に取得して連結する（アップロード時刻で絞る）。 */
  async fetchRange<T = Record<string, unknown>>(type: GarminSummaryType, startSec: number, endSec: number): Promise<T[]> {
    const out: T[] = [];
    for (const [s, e] of splitRange(startSec, endSec)) {
      out.push(...(await this.request<T[]>(`/${type}`, { query: { uploadStartTimeInSeconds: s, uploadEndTimeInSeconds: e } })));
    }
    return out;
  }
  /** 過去データの再配信を依頼する（結果は Webhook で届く。1 回 90 日まで）。 */
  async backfill(type: GarminSummaryType, startSec: number, endSec: number): Promise<number> {
    let n = 0;
    for (const [s, e] of splitRange(startSec, endSec, 90 * DAY)) {
      await this.request(`/backfill/${type}`, { query: { summaryStartTimeInSeconds: s, summaryEndTimeInSeconds: e } });
      n++;
    }
    return n;
  }
}

// ---- Webhook ----
export interface GarminPushItem { type: GarminSummaryType | string; userId: string; userAccessToken?: string; callbackURL?: string; data: Record<string, unknown> }
/**
 * Webhook の本文（{ dailies: [...], sleeps: [...] } の形）を 1 件ずつに展開する。
 * Garmin の送信元は署名で確認できないため、HTTPS・推測できない URL・userId の照合で守り、重い処理は応答後に行う（すぐ 200 を返す）。
 */
export function parseWebhook(body: unknown): GarminPushItem[] {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error('Garmin の Webhook の形式ではありません');
  const out: GarminPushItem[] = [];
  for (const [type, items] of Object.entries(body)) {
    if (!Array.isArray(items)) continue;
    for (const it of items) {
      if (typeof it !== 'object' || it === null || typeof (it as { userId?: unknown }).userId !== 'string') throw new Error(`${type} の項目に userId がありません`);
      const { userId, userAccessToken, callbackURL, ...data } = it as Record<string, unknown> & { userId: string };
      out.push({ type, userId, userAccessToken: userAccessToken as string | undefined, callbackURL: callbackURL as string | undefined, data });
    }
  }
  return out;
}
/** ping 方式の callbackURL を取得する。Garmin の API ホスト以外・HTTPS 以外は拒否する（SSRF の防止）。 */
export async function pullCallback(item: GarminPushItem, o: { allowedHosts?: string[]; fetch?: Fetch } = {}): Promise<unknown> {
  if (!item.callbackURL || !item.userAccessToken) throw new Error('callbackURL / userAccessToken がありません');
  const u = new URL(item.callbackURL);
  if (u.protocol !== 'https:' || !(o.allowedHosts ?? ['apis.garmin.com']).includes(u.hostname)) throw new Error(`許可されていない callbackURL です: ${u.hostname}`);
  const res = await (o.fetch ?? fetch)(u, { headers: { authorization: `Bearer ${item.userAccessToken}` } });
  if (!res.ok) throw new GarminError(`callbackURL の取得に失敗しました (${res.status})`, res.status, null);
  return res.json();
}

// ---- 要約（項目は存在しないことがある） ----
type Rec = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const hm = (sec?: number) => (sec === undefined ? undefined : `${Math.floor(sec / 3600)}h${String(Math.floor((sec % 3600) / 60)).padStart(2, '0')}m`);
const km = (m?: number) => (m === undefined ? undefined : Number((m / 1000).toFixed(2)));
const clean = <T extends Rec>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export const summarizeDaily = (d: Rec) => clean({ date: d.calendarDate, steps: num(d.steps), distanceKm: km(num(d.distanceInMeters)), activeKcal: num(d.activeKilocalories), restingHr: num(d.restingHeartRateInBeatsPerMinute), avgHr: num(d.averageHeartRateInBeatsPerMinute), floors: num(d.floorsClimbed) });
export const summarizeSleep = (s: Rec) => clean({ date: s.calendarDate, total: hm(num(s.durationInSeconds)), deep: hm(num(s.deepSleepDurationInSeconds)), light: hm(num(s.lightSleepDurationInSeconds)), rem: hm(num(s.remSleepInSeconds)), awake: hm(num(s.awakeDurationInSeconds)) });
export const summarizeActivity = (a: Rec) => {
  const start = num(a.startTimeInSeconds), off = num(a.startTimeOffsetInSeconds) ?? 0;
  return clean({ id: a.summaryId, type: a.activityType, startLocal: start === undefined ? undefined : new Date((start + off) * 1000).toISOString().slice(0, 19), duration: hm(num(a.durationInSeconds)), distanceKm: km(num(a.distanceInMeters)), avgHr: num(a.averageHeartRateInBeatsPerMinute), kcal: num(a.activeKilocalories) });
};
