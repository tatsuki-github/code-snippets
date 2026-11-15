/**
 * Garmin Connect「Personal API」クライアント（2026-10 開始・自分のデータの読み取り専用・fetch だけ・依存なし）。
 * Garmin Connect の設定ページで発行した API キーを、24 時間の Bearer トークンに交換して使う（申請・審査なし）。
 * 経路は Garmin 公式の Python クライアント（garmin/connect-personal-api-python）に合わせてある。応答の項目名は
 * 公式の Swagger で確認すること（ここでは JSON をそのまま返す）。キーは本人だけが使える（共有・販売は規約で禁止）。
 */
export const PERSONAL_API_BASE = 'https://personal.connectapi.garmin.com';
export const TOKEN_PATH = '/personalapitoken-service/personal-api/personal-api-key/token';

export class GarminPersonalError extends Error {
  constructor(message: string, readonly status: number, readonly body?: string) { super(message); this.name = 'GarminPersonalError'; }
}

export interface BearerToken { accessToken: string; /** UNIX 秒（JWT の exp） */ expiresAt: number }

/** JWT の exp を読む（署名は検証しない。有効期限の判断だけに使う）。 */
export function jwtExpiration(jwt: string): number {
  const part = jwt.split('.')[1];
  if (!part) throw new Error('トークンが JWT の形式ではありません');
  const exp = (JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='))) as { exp?: unknown }).exp;
  if (typeof exp !== 'number') throw new Error('トークンに exp がありません');
  return exp;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** 'YYYY-MM-DD'（または Date）に正規化する。存在しない日付（2026-02-30 など）は拒否する。 */
export function isoDate(d: string | Date): string {
  const s = typeof d === 'string' ? d : d.toISOString().slice(0, 10);
  const t = new Date(s + 'T00:00:00Z');
  if (!DATE.test(s) || Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== s) throw new RangeError(`日付は YYYY-MM-DD の実在する日で指定してください: ${s}`);
  return s;
}
/** [start, end]（両端を含む）を最大 maxDays 日ずつに分ける。 */
export function splitDates(start: string | Date, end: string | Date, maxDays: number): [string, string][] {
  const a = new Date(isoDate(start) + 'T00:00:00Z').getTime(), b = new Date(isoDate(end) + 'T00:00:00Z').getTime();
  if (b < a) throw new RangeError('end は start 以降にしてください');
  const out: [string, string][] = [];
  for (let s = a; s <= b; s += maxDays * 86400_000) out.push([new Date(s).toISOString().slice(0, 10), new Date(Math.min(s + (maxDays - 1) * 86400_000, b)).toISOString().slice(0, 10)]);
  return out;
}

export interface PersonalApiOptions {
  /** 発行したキー。画面に 1 度しか出ない。環境変数やキーチェーンから渡し、ログ・リポジトリへ入れない。 */
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  now?: () => number;
  /** 保存してあるトークンがあれば渡す。 */
  token?: BearerToken;
  /** トークンを取り直したら呼ばれる（ファイル等へキャッシュする）。 */
  onToken?: (t: BearerToken) => void | Promise<void>;
  /** 失効のこの秒数前に取り直す（既定 300）。 */
  refreshMarginSec?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}
type Query = Record<string, string | number | boolean | undefined>;

export class GarminPersonalClient {
  private token?: BearerToken;
  private pending: Promise<BearerToken> | null = null;
  private readonly f: typeof fetch;
  constructor(private readonly o: PersonalApiOptions) {
    if (!o.apiKey) throw new Error('apiKey が空です');
    this.token = o.token; this.f = o.fetch ?? fetch;
  }
  private now() { return Math.floor((this.o.now?.() ?? Date.now()) / 1000); }
  private base() { return (this.o.baseUrl ?? PERSONAL_API_BASE).replace(/\/+$/, ''); }

  /** キー → トークン（応答は JSON ではなく JWT の文字列そのもの）。 */
  async obtainToken(): Promise<BearerToken> {
    this.pending ??= (async () => {
      try {
        const res = await this.f(this.base() + TOKEN_PATH, { method: 'POST', headers: { authorization: `ApiKey ${this.o.apiKey}`, accept: '*/*' } });
        const text = (await res.text()).trim();
        if (res.status === 401 || res.status === 403) throw new GarminPersonalError('API キーが無効か期限切れです。Garmin Connect の設定で新しいキーを作成してください（キーは 1 つだけ有効）', res.status);
        if (!res.ok || !text) throw new GarminPersonalError(`トークンの取得に失敗しました (${res.status})`, res.status);
        const t = { accessToken: text, expiresAt: jwtExpiration(text) };
        await this.o.onToken?.(t);
        this.token = t;
        return t;
      } finally { this.pending = null; }
    })();
    return this.pending;
  }
  private async bearer(): Promise<string> {
    if (this.token && this.token.expiresAt - this.now() > (this.o.refreshMarginSec ?? 300)) return this.token.accessToken;
    return (await this.obtainToken()).accessToken;
  }

  private async send(path: string, query: Query | undefined, accept: string): Promise<Response> {
    const url = new URL(this.base() + path);
    for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) url.searchParams.set(k, String(v));
    let renewed = false;
    for (let attempt = 0; ; attempt++) {
      const res = await this.f(url, { headers: { authorization: `Bearer ${await this.bearer()}`, accept } });
      if (res.status === 401 && !renewed) { renewed = true; this.token = undefined; continue; }
      if ((res.status === 429 || res.status === 503) && attempt < (this.o.maxRetries ?? 2)) {
        const ra = Number(res.headers.get('retry-after'));
        await (this.o.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(Math.min(Number.isFinite(ra) && ra >= 0 ? ra * 1000 : 2 ** attempt * 1000, 60_000));
        continue;
      }
      if (!res.ok) throw new GarminPersonalError(`Garmin Personal API エラー ${res.status} GET ${path}`, res.status, (await res.text().catch(() => '')).slice(0, 500));
      return res;
    }
  }
  /** 任意の GET（未対応の経路用）。空の応答は null。 */
  async get<T = unknown>(path: string, query?: Query): Promise<T | null> {
    const text = await (await this.send(path, query, 'application/json')).text();
    return text ? (JSON.parse(text) as T) : null;
  }

  // ---- 日ごと・期間（日付は YYYY-MM-DD・両端を含む） ----
  dailySteps(start: string | Date, end: string | Date) { return this.get(`/usersummary-service/stats/steps/daily/${isoDate(start)}/${isoDate(end)}`); }
  dailyStress(start: string | Date, end: string | Date) { return this.get(`/usersummary-service/stats/stress/daily/${isoDate(start)}/${isoDate(end)}`); }
  dailyHydration(start: string | Date, end: string | Date) { return this.get(`/usersummary-service/stats/hydration/daily/${isoDate(start)}/${isoDate(end)}`); }
  /** 応答は { data: [...] } 形式（1 日でも）。 */
  dailySummaries(start: string | Date, end: string | Date) { return this.get('/usersummary-service/v2/dailysummaries', { startDate: isoDate(start), endDate: isoDate(end) }); }
  weightMeasurements(start: string | Date, end: string | Date) { return this.get(`/weight-service/weight/range/${isoDate(start)}/${isoDate(end)}`, { includeAll: true }); }
  weightGoals(start: string | Date, end: string | Date) { return this.get(`/goal-service/goal/user/effective/weightgoal/${isoDate(start)}/${isoDate(end)}`); }
  sleep(date: string | Date) { return this.get('/sleep-service/sleep/dailySleep', { date: isoDate(date) }); }
  sleepSummaries(start: string | Date, end: string | Date) { return this.get('/sleep-service/sleep/dailySleepSummariesByDate', { startDate: isoDate(start), endDate: isoDate(end) }); }
  bodyBattery(start: string | Date, end: string | Date, chunks?: number) { return this.get('/wellness-service/wellness/bodyBattery/reports/daily', { startDate: isoDate(start), endDate: isoDate(end), chunks }); }
  heartRate(date: string | Date) { return this.get('/wellness-service/wellness/dailyHeartRate', { date: isoDate(date) }); }
  hrv(date: string | Date) { return this.get(`/hrv-service/hrv/${isoDate(date)}`); }
  hrvSummaries(start: string | Date, end: string | Date) { return this.get(`/hrv-service/hrv/daily/${isoDate(start)}/${isoDate(end)}`); }
  vo2max(start: string | Date, end: string | Date, sport?: string) { return this.get(`/metrics-service/metrics/maxmet/daily/${isoDate(start)}/${isoDate(end)}`, { sport }); }
  spo2(date: string | Date) { return this.get(`/wellness-service/wellness/daily/spo2acclimation/${isoDate(date)}`); }
  fitnessAge(date: string | Date) { return this.get(`/fitnessage-service/fitnessage/v2/${isoDate(date)}`); }
  foodLogs(date: string | Date) { return this.get(`/nutrition-service/food/logs/${isoDate(date)}`); }
  menstrualSummary(date: string | Date) { return this.get(`/periodichealth-service/menstrualcycle/summary/${isoDate(date)}`); }
  heartRateZones() { return this.get('/biometric-service/heartRateZones/v2'); }
  profileSettings() { return this.get('/userprofile-service/userprofile/settings'); }
  wellnessActivitySummaries(start: string | Date, end: string | Date) { return this.get(`/wellnessactivity-service/activity/summary/range/${isoDate(start)}/${isoDate(end)}`); }

  // ---- アクティビティ ----
  activityTypes() { return this.get('/activity-service/activity/activityTypes/simple'); }
  /** start は 0 始まりの位置、limit は件数。activityType は activityTypes() の親の種類キー。 */
  searchActivities(q: { start?: number; limit?: number; startDate?: string | Date; endDate?: string | Date; activityType?: string } = {}) {
    return this.get('/activitylist-service/activities/search/activities', { start: q.start ?? 0, limit: q.limit ?? 20, startDate: q.startDate ? isoDate(q.startDate) : undefined, endDate: q.endDate ? isoDate(q.endDate) : undefined, activityType: q.activityType });
  }
  /** 全件を順に返す（件数が limit 未満で終わる）。maxItems で打ち切れる。 */
  async *iterateActivities(q: { startDate?: string | Date; endDate?: string | Date; activityType?: string; pageSize?: number; maxItems?: number } = {}): AsyncGenerator<Record<string, unknown>> {
    const limit = q.pageSize ?? 50; let n = 0;
    for (let start = 0; ; start += limit) {
      const page = (await this.searchActivities({ ...q, start, limit })) as Record<string, unknown>[] | null;
      for (const a of page ?? []) { if (q.maxItems !== undefined && n >= q.maxItems) return; n++; yield a; }
      if (!page || page.length < limit) return;
    }
  }
  async getActivity(id: number | string) { return this.get(`/activity-service/activity/${positiveId(id)}`); }
  async activityWorkouts(id: number | string) { return this.get(`/activity-service/activity/${positiveId(id)}/workouts`); }
  /** 元のファイル（ZIP の中に FIT）をバイト列で返す。 */
  async downloadActivity(id: number | string, o: { maxBytes?: number } = {}): Promise<Uint8Array> {
    const res = await this.send(`/download-service/files/activity/${positiveId(id)}`, undefined, 'application/zip, application/x-zip-compressed, application/octet-stream');
    const buf = new Uint8Array(await res.arrayBuffer());
    if (!buf.length) throw new GarminPersonalError('ダウンロードの内容が空です', res.status);
    if (buf.length > (o.maxBytes ?? 100 * 1024 * 1024)) throw new GarminPersonalError('ダウンロードが大きすぎます', res.status);
    return buf;
  }

  /** 期間が API の上限を超えても、maxDays 日ずつに分けて連結する（steps / stress は 28 日・sleep / body battery は 31 日が上限と報告されている）。 */
  async rangeChunked<T = unknown>(fn: (s: string, e: string) => Promise<unknown>, start: string | Date, end: string | Date, maxDays = 28): Promise<T[]> {
    const out: T[] = [];
    for (const [s, e] of splitDates(start, end, maxDays)) {
      const r = await fn(s, e);
      if (Array.isArray(r)) out.push(...(r as T[])); else if (r && Array.isArray((r as { data?: unknown }).data)) out.push(...((r as { data: T[] }).data)); else if (r != null) out.push(r as T);
    }
    return out;
  }
}
const positiveId = (id: number | string) => {
  const s = String(id);
  if (!/^[1-9]\d{0,18}$/.test(s)) throw new RangeError('activity_id は正の整数で指定してください'); // パスの組み立てへ変な文字を入れさせない
  return s;
};

/** ZIP（ストア・Deflate なし）の最初のエントリ名を読む。FIT の取り出しは ZIP の部品（zipArchive）か fit-file-parser で。 */
export const looksLikeZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b;
