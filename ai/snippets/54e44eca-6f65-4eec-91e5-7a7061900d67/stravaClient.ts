/**
 * Strava API v3 クライアント（fetch だけ・依存なし）。
 * OAuth（認可URL・コード交換・トークン更新の自動化）、レート制限の追跡、ページング、Webhook、単位の整形を備える。
 * client_secret と refresh_token はサーバー側だけで扱うこと（ブラウザへ出さない）。
 */
export const STRAVA_AUTHORIZE_URL = 'https://www.strava.com/oauth/authorize';
export const STRAVA_TOKEN_URL = 'https://www.strava.com/oauth/token';
export const STRAVA_API_BASE = 'https://www.strava.com/api/v3';

export type StravaScope = 'read' | 'read_all' | 'profile:read_all' | 'profile:write' | 'activity:read' | 'activity:read_all' | 'activity:write';

export interface StravaTokens {
  accessToken: string;
  refreshToken: string;
  /** 失効時刻（UNIX 秒） */
  expiresAt: number;
  athleteId?: number;
  /** ユーザーが実際に許可したスコープ（コールバックの scope クエリ）。 */
  scope?: string[];
}

export class StravaError extends Error {
  constructor(message: string, readonly status: number, readonly body: unknown, readonly rateLimit?: StravaRateLimit) {
    super(message);
    this.name = 'StravaError';
  }
  /** 15 分または日次の上限超過。 */
  get isRateLimited() { return this.status === 429; }
}

export interface StravaRateLimit {
  /** [15分, 日次] の上限 */
  limit: [number, number];
  /** [15分, 日次] の使用量 */
  usage: [number, number];
}

const pair = (v: string | null): [number, number] | null => {
  if (!v) return null;
  const [a, b] = v.split(',').map((x) => Number(x.trim()));
  return Number.isFinite(a) && Number.isFinite(b) ? [a!, b!] : null;
};
/** 応答ヘッダー（X-RateLimit-Limit / X-RateLimit-Usage。Strava は「15分,日次」の形式）を読む。 */
export function parseRateLimit(h: Headers): StravaRateLimit | undefined {
  const limit = pair(h.get('x-ratelimit-limit') ?? h.get('x-readratelimit-limit'));
  const usage = pair(h.get('x-ratelimit-usage') ?? h.get('x-readratelimit-usage'));
  return limit && usage ? { limit, usage } : undefined;
}

export function buildAuthorizeUrl(o: { clientId: string | number; redirectUri: string; scopes: StravaScope[]; state: string; force?: boolean }): string {
  if (!o.state) throw new Error('state（CSRF 対策の乱数）は必須です');
  const u = new URL(STRAVA_AUTHORIZE_URL);
  u.searchParams.set('client_id', String(o.clientId));
  u.searchParams.set('redirect_uri', o.redirectUri);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('approval_prompt', o.force ? 'force' : 'auto');
  u.searchParams.set('scope', o.scopes.join(','));
  u.searchParams.set('state', o.state);
  return u.toString();
}

/** コールバックの URL を検証して code と許可スコープを取り出す。state の不一致・拒否・必要スコープの不足は例外。 */
export function parseCallback(url: string | URL, expectedState: string, requiredScopes: StravaScope[] = []): { code: string; scope: string[] } {
  const p = new URL(url, 'http://localhost').searchParams;
  if (p.get('error')) throw new Error(`Strava の認可が拒否されました: ${p.get('error')}`);
  if (p.get('state') !== expectedState) throw new Error('state が一致しません（CSRF の可能性）');
  const code = p.get('code');
  if (!code) throw new Error('code がありません');
  const scope = (p.get('scope') ?? '').split(',').filter(Boolean);
  const missing = requiredScopes.filter((s) => !scope.includes(s));
  if (missing.length) throw new Error(`許可されたスコープが不足しています: ${missing.join(', ')}`);
  return { code, scope };
}

type Fetch = typeof fetch;
interface TokenResponse { access_token: string; refresh_token: string; expires_at: number; athlete?: { id: number } }

async function tokenRequest(fetchImpl: Fetch, body: Record<string, string>, scope?: string[]): Promise<StravaTokens> {
  const res = await fetchImpl(STRAVA_TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
  const json = (await res.json().catch(() => null)) as TokenResponse | null;
  if (!res.ok || !json?.access_token) throw new StravaError(`トークンの取得に失敗しました (${res.status})`, res.status, json);
  return { accessToken: json.access_token, refreshToken: json.refresh_token, expiresAt: json.expires_at, athleteId: json.athlete?.id, scope };
}

export const exchangeCode = (c: { clientId: string | number; clientSecret: string; code: string; scope?: string[]; fetch?: Fetch }) =>
  tokenRequest(c.fetch ?? fetch, { client_id: String(c.clientId), client_secret: c.clientSecret, code: c.code, grant_type: 'authorization_code' }, c.scope);

/** refresh_token は更新のたびに新しいものが返る場合がある。必ず返ってきた方を保存し直す。 */
export const refreshTokens = (c: { clientId: string | number; clientSecret: string; refreshToken: string; scope?: string[]; fetch?: Fetch }) =>
  tokenRequest(c.fetch ?? fetch, { client_id: String(c.clientId), client_secret: c.clientSecret, refresh_token: c.refreshToken, grant_type: 'refresh_token' }, c.scope);

export interface StravaClientOptions {
  clientId: string | number;
  clientSecret: string;
  tokens: StravaTokens;
  /** トークンが更新されたら呼ばれる。DB などへ保存する（失敗したら例外を投げてよい）。 */
  onTokens?: (t: StravaTokens) => void | Promise<void>;
  fetch?: Fetch;
  /** 失効のこの秒数前に更新する（既定 60）。 */
  refreshMarginSec?: number;
  now?: () => number;
  /** 使用量がこの割合を超えたら RateLimitGuard 例外にする（既定 0.95）。 */
  rateLimitGuard?: number;
}

export interface StravaActivity {
  id: number; name: string; type: string; sport_type?: string; start_date: string; start_date_local: string; timezone?: string;
  distance: number; moving_time: number; elapsed_time: number; total_elevation_gain: number;
  average_speed?: number; max_speed?: number; average_heartrate?: number; max_heartrate?: number;
  map?: { id: string; summary_polyline?: string | null; polyline?: string | null };
  [k: string]: unknown;
}
export type StravaStreamKey = 'time' | 'distance' | 'latlng' | 'altitude' | 'velocity_smooth' | 'heartrate' | 'cadence' | 'watts' | 'temp' | 'moving' | 'grade_smooth';

export class StravaClient {
  private tokens: StravaTokens;
  private refreshing: Promise<StravaTokens> | null = null;
  private readonly fetchImpl: Fetch;
  /** 直近の応答から読み取ったレート制限。 */
  lastRateLimit?: StravaRateLimit;

  constructor(private readonly o: StravaClientOptions) {
    this.tokens = { ...o.tokens };
    this.fetchImpl = o.fetch ?? fetch;
  }

  get currentTokens(): StravaTokens { return { ...this.tokens }; }
  private now() { return Math.floor((this.o.now?.() ?? Date.now()) / 1000); }

  /** 有効なアクセストークンを返す。失効間近なら更新する（同時に呼ばれても更新は 1 回）。 */
  async accessToken(): Promise<string> {
    if (this.tokens.expiresAt - this.now() > (this.o.refreshMarginSec ?? 60)) return this.tokens.accessToken;
    return (await this.refresh()).accessToken;
  }

  async refresh(): Promise<StravaTokens> {
    this.refreshing ??= (async () => {
      try {
        const t = await refreshTokens({ clientId: this.o.clientId, clientSecret: this.o.clientSecret, refreshToken: this.tokens.refreshToken, scope: this.tokens.scope, fetch: this.fetchImpl });
        t.athleteId ??= this.tokens.athleteId;
        await this.o.onTokens?.(t); // 保存に失敗したら新しいトークンを採用しない（古い refresh_token を失わないため）
        this.tokens = t;
        return t;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  async request<T>(path: string, init: { method?: string; query?: Record<string, string | number | boolean | undefined>; body?: Record<string, string | number | boolean> } = {}): Promise<T> {
    const guard = this.o.rateLimitGuard ?? 0.95;
    const rl = this.lastRateLimit;
    if (rl && (rl.usage[0] >= rl.limit[0] * guard || rl.usage[1] >= rl.limit[1] * guard)) {
      throw new StravaError('レート制限に近づいたため送信しませんでした（15 分の枠は 15 分後、日次の枠は UTC 0 時にリセット）', 429, null, rl);
    }
    const url = new URL(STRAVA_API_BASE + path);
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    const send = async () => this.fetchImpl(url, {
      method: init.method ?? 'GET',
      headers: { authorization: `Bearer ${await this.accessToken()}`, ...(init.body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
      body: init.body ? new URLSearchParams(Object.entries(init.body).map(([k, v]) => [k, String(v)])) : undefined,
    });
    let res = await send();
    if (res.status === 401) { // 失効の手前で取り消された等。1 回だけ更新して再試行する
      await this.refresh();
      res = await send();
    }
    this.lastRateLimit = parseRateLimit(res.headers) ?? this.lastRateLimit;
    const text = await res.text();
    const body = text ? (() => { try { return JSON.parse(text); } catch { return text; } })() : null;
    if (!res.ok) throw new StravaError(`Strava API エラー ${res.status} ${init.method ?? 'GET'} ${path}`, res.status, body, this.lastRateLimit);
    return body as T;
  }

  getAthlete() { return this.request<{ id: number; firstname: string; lastname: string; [k: string]: unknown }>('/athlete'); }
  getActivity(id: number, includeAllEfforts = false) { return this.request<StravaActivity>(`/activities/${id}`, { query: { include_all_efforts: includeAllEfforts } }); }
  getAthleteStats(athleteId: number) { return this.request<Record<string, unknown>>(`/athletes/${athleteId}/stats`); }
  updateActivity(id: number, fields: { name?: string; description?: string; type?: string; sport_type?: string; gear_id?: string; commute?: boolean; trainer?: boolean }) {
    return this.request<StravaActivity>(`/activities/${id}`, { method: 'PUT', body: fields as Record<string, string | number | boolean> });
  }
  /** 各ストリームを配列として返す（key_by_type）。 */
  async getStreams(activityId: number, keys: StravaStreamKey[]): Promise<Partial<Record<StravaStreamKey, { data: unknown[]; series_type: string; original_size: number; resolution: string }>>> {
    return this.request(`/activities/${activityId}/streams`, { query: { keys: keys.join(','), key_by_type: true } });
  }
  /** アクセス許可を取り消す（以降このトークンは使えない）。 */
  async deauthorize() {
    const res = await this.fetchImpl('https://www.strava.com/oauth/deauthorize', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ access_token: await this.accessToken() }) });
    if (!res.ok) throw new StravaError(`取り消しに失敗しました (${res.status})`, res.status, null);
  }

  /** アクティビティの一覧（1 ページ分）。per_page は最大 200。after / before は UNIX 秒。 */
  listActivities(q: { after?: number; before?: number; page?: number; perPage?: number } = {}) {
    return this.request<StravaActivity[]>('/athlete/activities', { query: { after: q.after, before: q.before, page: q.page ?? 1, per_page: Math.min(q.perPage ?? 100, 200) } });
  }
  /** 全件を新しい順に順次返す。空のページ（または per_page 未満）で終わる。maxItems で打ち切れる。 */
  async *iterateActivities(q: { after?: number; before?: number; perPage?: number; maxItems?: number } = {}): AsyncGenerator<StravaActivity> {
    const perPage = Math.min(q.perPage ?? 100, 200);
    let n = 0;
    for (let page = 1; ; page++) {
      const items = await this.listActivities({ ...q, page, perPage });
      for (const a of items) {
        if (q.maxItems !== undefined && n >= q.maxItems) return;
        n++;
        yield a;
      }
      if (items.length < perPage) return;
    }
  }
}

// ---- Webhook（イベント購読） ----
export interface StravaWebhookEvent {
  object_type: 'activity' | 'athlete';
  object_id: number;
  aspect_type: 'create' | 'update' | 'delete';
  owner_id: number;
  subscription_id: number;
  event_time: number;
  updates?: Record<string, unknown>;
}

/** 購読登録時の GET 検証。正しければ返すべき JSON を、違えば null を返す（その場合は 403 を返す）。 */
export function webhookChallenge(query: URLSearchParams | Record<string, string | undefined>, verifyToken: string): { 'hub.challenge': string } | null {
  const get = (k: string) => (query instanceof URLSearchParams ? query.get(k) : query[k]) ?? null;
  const challenge = get('hub.challenge');
  return get('hub.mode') === 'subscribe' && get('hub.verify_token') === verifyToken && challenge ? { 'hub.challenge': challenge } : null;
}

/** イベント本文の検証。Strava は署名を付けないため、subscription_id（登録時に得た値）で送信元を絞る。重い処理は 2 秒以内に 200 を返した後で行う。 */
export function parseWebhookEvent(body: unknown, expectedSubscriptionId: number): StravaWebhookEvent {
  const e = body as Partial<StravaWebhookEvent> | null;
  if (!e || typeof e !== 'object' || typeof e.object_id !== 'number' || typeof e.owner_id !== 'number' || (e.object_type !== 'activity' && e.object_type !== 'athlete') || !['create', 'update', 'delete'].includes(e.aspect_type as string)) {
    throw new Error('Strava の Webhook イベントの形式ではありません');
  }
  if (e.subscription_id !== expectedSubscriptionId) throw new Error('subscription_id が一致しません');
  return e as StravaWebhookEvent;
}

/** Webhook の購読を登録する（アプリごとに 1 つ）。callbackUrl は公開された HTTPS で、GET の検証に応答できること。 */
export async function createWebhookSubscription(c: { clientId: string | number; clientSecret: string; callbackUrl: string; verifyToken: string; fetch?: Fetch }): Promise<{ id: number }> {
  const res = await (c.fetch ?? fetch)(`${STRAVA_API_BASE}/push_subscriptions`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: String(c.clientId), client_secret: c.clientSecret, callback_url: c.callbackUrl, verify_token: c.verifyToken }),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new StravaError(`購読の登録に失敗しました (${res.status})`, res.status, json);
  return json as { id: number };
}

// ---- 整形 ----
/** 秒 → "1:02:03" / "5:07" */
export function formatDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(r).padStart(2, '0')}`;
}
/** m/s → 1 km あたりのペース "5:30"。止まっている（0）なら null。 */
export function paceMinPerKm(speedMs: number): string | null {
  if (!(speedMs > 0)) return null;
  const sec = Math.round(1000 / speedMs);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
export const metersToKm = (m: number, digits = 2) => Number((m / 1000).toFixed(digits));
export const msToKmh = (v: number) => Number((v * 3.6).toFixed(1));

/** Google エンコード形式のポリライン（map.summary_polyline）を [緯度, 経度] の列へ。 */
export function decodePolyline(encoded: string, precision = 5): [number, number][] {
  const f = 10 ** precision;
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let shift = 0, result = 0, b: number;
    do {
      if (i >= encoded.length) throw new Error('ポリラインが途中で終わっています');
      b = encoded.charCodeAt(i++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    lat += next();
    lng += next();
    out.push([lat / f, lng / f]);
  }
  return out;
}
