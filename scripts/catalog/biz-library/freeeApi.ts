/** freee API（会計・人事労務など）クライアント。OAuth2 のアクセストークンを 401 で自動更新（リフレッシュトークンは使い捨てのため、同時更新を 1 回にまとめて保存）、ページング全件取得、レート制限(429)の再試行。 */
type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => Promise<{ ok: boolean; status: number; headers: { get(n: string): string | null }; text(): Promise<string> }>;

export class FreeeError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'FreeeError';
  }
}
export type FreeeTokens = { accessToken: string; refreshToken: string; expiresAt?: number };
export type FreeeClientOptions = {
  clientId: string; clientSecret: string;
  /** 保存済みトークンの取得・保存。リフレッシュトークンは更新のたびに新しくなるため、更新後は必ず保存すること（保存に失敗すると以後ログインし直しになる）。 */
  loadTokens: () => Promise<FreeeTokens>;
  saveTokens: (t: FreeeTokens) => Promise<void>;
  fetchImpl?: Fetch; sleep?: (ms: number) => Promise<void>; now?: () => number; maxRetries?: number;
};

export function createFreeeClient(o: FreeeClientOptions) {
  const f = o.fetchImpl ?? (fetch as unknown as Fetch);
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = o.now ?? Date.now;
  let refreshing: Promise<FreeeTokens> | null = null;

  async function refresh(old: FreeeTokens): Promise<FreeeTokens> {
    // 同時に複数のリクエストが 401 になっても更新は 1 回だけ（使い捨てのリフレッシュトークンを二重に使わない）
    refreshing ??= (async () => {
      const res = await f('https://accounts.secure.freee.co.jp/public_api/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'refresh_token', client_id: o.clientId, client_secret: o.clientSecret, refresh_token: old.refreshToken }).toString(),
      });
      const text = await res.text();
      if (!res.ok) throw new FreeeError(res.status, `freee token refresh failed: HTTP ${res.status} ${text.slice(0, 200)}`);
      const j = JSON.parse(text) as { access_token: string; refresh_token: string; expires_in?: number };
      const t: FreeeTokens = { accessToken: j.access_token, refreshToken: j.refresh_token, expiresAt: j.expires_in ? now() + j.expires_in * 1000 : undefined };
      await o.saveTokens(t);
      return t;
    })().finally(() => { refreshing = null; });
    return refreshing;
  }

  /** path は `/api/1/...`（会計）や `/hr/api/v1/...`（人事労務）の形式のみ許可。 */
  async function request<T>(method: string, path: string, init: { query?: Record<string, string | number | undefined>; body?: unknown } = {}): Promise<T> {
    if (!/^\/(api\/\d+|hr\/api\/v\d+)\//.test(path) || path.includes('..') || path.includes('//')) throw new RangeError('path must start with /api/<n>/ or /hr/api/v<n>/');
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(init.query ?? {})) if (v !== undefined) qs.set(k, String(v));
    const url = `https://api.freee.co.jp${path}${qs.size ? `?${qs}` : ''}`;
    let tokens = await o.loadTokens();
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const res = await f(url, { method, headers: { Authorization: `Bearer ${tokens.accessToken}`, 'Content-Type': 'application/json' }, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
      if (res.status === 401 && !refreshed) {
        tokens = await refresh(tokens);
        refreshed = true;
        continue;
      }
      if (res.status === 429 && attempt < (o.maxRetries ?? 3)) {
        const wait = Number(res.headers.get('retry-after'));
        await sleep(Number.isFinite(wait) && wait > 0 ? Math.min(wait, 60) * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      const text = await res.text();
      if (!res.ok) throw new FreeeError(res.status, `freee API failed: HTTP ${res.status} ${text.slice(0, 200)}`);
      return (text ? JSON.parse(text) : {}) as T;
    }
  }

  /** offset/limit 形式の一覧を最後まで取得する。key はレスポンス内の配列名（例: 'deals'）。上限 maxItems で打ち切り（暴走防止）。 */
  async function listAll<T>(path: string, key: string, query: Record<string, string | number | undefined> = {}, maxItems = 100_000): Promise<T[]> {
    const limit = 100;
    const out: T[] = [];
    for (let offset = 0; out.length < maxItems; offset += limit) {
      const page = (await request<Record<string, T[]>>('GET', path, { query: { ...query, limit, offset } }))[key] ?? [];
      out.push(...page);
      if (page.length < limit) break;
    }
    return out.slice(0, maxItems);
  }
  return { request, listAll };
}
