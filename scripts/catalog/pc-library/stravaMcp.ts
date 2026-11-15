import { StravaClient, buildAuthorizeUrl, exchangeCode, formatDuration, metersToKm, paceMinPerKm, parseCallback, type StravaActivity, type StravaScope, type StravaStreamKey, type StravaTokens } from './stravaClient';
import type { McpTool } from './mcpServerTemplate';

/**
 * Strava の MCP サーバー用ツール一式（stravaClient + mcpServerTemplate）。
 * - 既定は読み取り専用。更新系（strava_update_activity）は allowWrite: true のときだけ登録する。
 * - 返すのは要約した値だけ。アクセストークン・refresh_token・client_secret は決して返さない。
 * - 件数・期間・ストリームの点数に上限を設け、モデルの文脈を使い切らないようにする。
 */
const SPORT_KM = new Set(['Run', 'Ride', 'Walk', 'Hike', 'Swim', 'VirtualRide', 'TrailRun', 'Rowing', 'Ski', 'NordicSki']);

export function summarizeActivity(a: StravaActivity) {
  const speed = a.average_speed ?? (a.moving_time > 0 ? a.distance / a.moving_time : 0);
  return {
    id: a.id, name: a.name, sport: a.sport_type ?? a.type, startLocal: a.start_date_local,
    distanceKm: metersToKm(a.distance), movingTime: formatDuration(a.moving_time), elevationGainM: Math.round(a.total_elevation_gain),
    ...(a.type === 'Run' || a.type === 'TrailRun' || a.type === 'Walk' ? { paceMinPerKm: paceMinPerKm(speed) } : { avgSpeedKmh: Number((speed * 3.6).toFixed(1)) }),
    ...(a.average_heartrate ? { avgHeartrate: Math.round(a.average_heartrate) } : {}),
  };
}

/** 週（月曜始まり・ローカル日付）ごとの距離・時間・件数の集計。 */
export function weeklyTotals(acts: StravaActivity[]) {
  const weeks = new Map<string, { weekStart: string; count: number; distanceKm: number; movingSec: number; elevationM: number }>();
  for (const a of acts) {
    const d = new Date(a.start_date_local.slice(0, 10) + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const key = d.toISOString().slice(0, 10);
    const w = weeks.get(key) ?? { weekStart: key, count: 0, distanceKm: 0, movingSec: 0, elevationM: 0 };
    w.count++; w.distanceKm += a.distance / 1000; w.movingSec += a.moving_time; w.elevationM += a.total_elevation_gain;
    weeks.set(key, w);
  }
  return [...weeks.values()].sort((x, y) => (x.weekStart < y.weekStart ? 1 : -1)).map((w) => ({ weekStart: w.weekStart, count: w.count, distanceKm: Number(w.distanceKm.toFixed(1)), movingTime: formatDuration(w.movingSec), elevationM: Math.round(w.elevationM) }));
}

/** 配列を最大 n 点に間引く（先頭と末尾を残す）。 */
export function downsample<T>(xs: T[], n: number): T[] {
  if (xs.length <= n || n < 2) return xs.slice(0, Math.max(n, 0));
  return Array.from({ length: n }, (_, i) => xs[Math.round((i * (xs.length - 1)) / (n - 1))]!);
}

const int = (min: number, max: number) => ({ type: 'integer' as const, minimum: min, maximum: max });

export function createStravaTools(strava: StravaClient, o: { allowWrite?: boolean; maxActivities?: number } = {}): McpTool[] {
  const cap = o.maxActivities ?? 200;
  const recent = async (days: number, limit: number) => {
    const out: StravaActivity[] = [];
    for await (const a of strava.iterateActivities({ after: Math.floor(Date.now() / 1000) - days * 86400, maxItems: limit })) out.push(a);
    return out;
  };
  const tools: McpTool[] = [
    { name: 'strava_get_athlete', description: 'ログイン中の Strava ユーザーのプロフィールを返す（読み取り専用）', inputSchema: { type: 'object', properties: {} },
      run: async () => { const a = await strava.getAthlete(); return { id: a.id, name: `${a.firstname} ${a.lastname}`.trim(), city: a.city, country: a.country }; } },
    { name: 'strava_list_activities', description: '直近 days 日（既定 30）・最大 limit 件（既定 30）のアクティビティを新しい順に要約して返す。距離・時間・ペース/速度・獲得標高・平均心拍。', inputSchema: { type: 'object', properties: { days: int(1, 365), limit: int(1, cap) } },
      run: async (a) => (await recent(Number(a.days ?? 30), Number(a.limit ?? 30))).map(summarizeActivity) },
    { name: 'strava_get_activity', description: 'アクティビティ 1 件の詳細（要約・説明・ラップ数・使用ギア）を返す', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1 } } },
      run: async (a) => { const x = await strava.getActivity(Number(a.id)); return { ...summarizeActivity(x), description: x.description ?? null, gear: (x.gear as { name?: string } | undefined)?.name ?? null, lapCount: Array.isArray(x.laps) ? x.laps.length : undefined, calories: x.calories }; } },
    { name: 'strava_get_streams', description: 'アクティビティの時系列データ（心拍・ペース・標高など）を、最大 points 点（既定 100）に間引いて返す', inputSchema: { type: 'object', required: ['id', 'keys'], properties: { id: { type: 'integer', minimum: 1 }, keys: { type: 'array', minItems: 1, items: { type: 'string', enum: ['time', 'distance', 'altitude', 'velocity_smooth', 'heartrate', 'cadence', 'watts', 'grade_smooth'] } }, points: int(10, 500) } },
      run: async (a) => {
        const s = await strava.getStreams(Number(a.id), a.keys as StravaStreamKey[]);
        return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, { originalSize: v!.original_size, data: downsample(v!.data, Number(a.points ?? 100)) }]));
      } },
    { name: 'strava_weekly_summary', description: '直近 weeks 週間（既定 8）の週ごとの合計（回数・距離・時間・獲得標高）を返す。sport（Run / Ride など）で絞れる。', inputSchema: { type: 'object', properties: { weeks: int(1, 26), sport: { type: 'string' } } },
      run: async (a) => { const acts = (await recent(Number(a.weeks ?? 8) * 7, 1000)).filter((x) => !a.sport || (x.sport_type ?? x.type) === a.sport || x.type === a.sport); return weeklyTotals(acts); } },
    { name: 'strava_get_stats', description: 'ログイン中のユーザーの通算・年間・直近 4 週間の統計を返す', inputSchema: { type: 'object', properties: {} },
      run: async () => { const me = await strava.getAthlete(); const st = await strava.getAthleteStats(me.id); return Object.fromEntries(Object.entries(st).filter(([k]) => /^(recent|ytd|all)_/.test(k))); } },
  ];
  if (o.allowWrite) {
    tools.push({ name: 'strava_update_activity', description: 'アクティビティの名前・説明を更新する（書き込み。activity:write スコープが必要）', inputSchema: { type: 'object', required: ['id'], properties: { id: { type: 'integer', minimum: 1 }, name: { type: 'string', maxLength: 200 }, description: { type: 'string', maxLength: 2000 } } },
      run: async (a) => { const x = await strava.updateActivity(Number(a.id), { ...(a.name !== undefined ? { name: String(a.name) } : {}), ...(a.description !== undefined ? { description: String(a.description) } : {}) }); return summarizeActivity(x); } });
  }
  void SPORT_KM;
  return tools;
}

// ---- トークンの保存と初回の認可（ローカル PC 用） ----
export interface TokenStore { load(): Promise<StravaTokens | null>; save(t: StravaTokens): Promise<void> }

/** JSON ファイルへの保存（所有者のみ読み書き可 0600。一時ファイルへ書いてから置き換える）。 */
export function fileTokenStore(path: string): TokenStore {
  return {
    async load() {
      const { readFile } = await import('node:fs/promises');
      try { return JSON.parse(await readFile(path, 'utf8')) as StravaTokens; } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null; throw e; }
    },
    async save(t) {
      const { writeFile, rename, mkdir } = await import('node:fs/promises');
      const { dirname } = await import('node:path');
      await mkdir(dirname(path), { recursive: true });
      const tmp = `${path}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify(t), { mode: 0o600 });
      await rename(tmp, path);
    },
  };
}

/** 127.0.0.1 の一時サーバーで認可のコールバックを受け、トークンを保存する。URL は onUrl に渡す（stderr へ出す・ブラウザで開く）。 */
export async function authorizeLocally(c: { clientId: string | number; clientSecret: string; scopes: StravaScope[]; store: TokenStore; port?: number; onUrl: (url: string) => void; timeoutMs?: number; fetch?: typeof fetch }): Promise<StravaTokens> {
  const { createServer } = await import('node:http');
  const { randomBytes } = await import('node:crypto');
  const state = randomBytes(16).toString('hex');
  return new Promise<StravaTokens>((resolve, reject) => {
    const server = createServer(async (req, res) => {
      if (!req.url?.startsWith('/callback')) { res.writeHead(404).end(); return; }
      const cb = new URL(req.url, 'http://127.0.0.1');
      if (cb.searchParams.get('state') !== state) { res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('state が一致しません'); return; } // 無関係なアクセスで認可を中断させない（待ち続ける）
      try {
        const { code, scope } = parseCallback(cb, state, c.scopes.filter((s) => s !== 'read'));
        const tokens = await exchangeCode({ clientId: c.clientId, clientSecret: c.clientSecret, code, scope, fetch: c.fetch });
        await c.store.save(tokens);
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end('Strava との連携が完了しました。このタブは閉じて構いません。');
        done(() => resolve(tokens));
      } catch (e) {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' }).end('認可に失敗しました。ターミナルを確認してください。');
        done(() => reject(e));
      }
    });
    const timer = setTimeout(() => done(() => reject(new Error('認可がタイムアウトしました'))), c.timeoutMs ?? 300_000);
    const done = (f: () => void) => { clearTimeout(timer); server.close(); f(); };
    server.on('error', (e) => done(() => reject(e)));
    server.listen(c.port ?? 0, '127.0.0.1', () => {
      const port = (server.address() as { port: number }).port;
      c.onUrl(buildAuthorizeUrl({ clientId: c.clientId, redirectUri: `http://127.0.0.1:${port}/callback`, scopes: c.scopes, state }));
    });
  });
}
