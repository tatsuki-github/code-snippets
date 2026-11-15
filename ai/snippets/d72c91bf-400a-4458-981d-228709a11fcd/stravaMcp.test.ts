import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { StravaClient } from './stravaClient';
import { authorizeLocally, createStravaTools, downsample, fileTokenStore, summarizeActivity, weeklyTotals } from './stravaMcp';
import { createMcpServer } from './mcpServerTemplate';

const act = (o: Record<string, unknown> = {}) => ({ id: 1, name: 'Morning Run', type: 'Run', sport_type: 'Run', start_date: '2026-11-09T21:00:00Z', start_date_local: '2026-11-10T06:00:00Z', distance: 10000, moving_time: 3000, elapsed_time: 3100, total_elevation_gain: 52.4, average_speed: 3.3333, average_heartrate: 151.2, ...o });
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
const SECRET = 'SECRET_ACCESS_TOKEN';
const mk = (handler: (u: URL) => unknown, allowWrite = false) => {
  const strava = new StravaClient({ clientId: 1, clientSecret: 'CSEC', tokens: { accessToken: SECRET, refreshToken: 'SECRET_REFRESH', expiresAt: 1e12 }, now: () => 0, fetch: (async (u: any) => json(handler(new URL(String(u))))) as any });
  return createMcpServer({ name: 't', version: '1' }, createStravaTools(strava, { allowWrite }));
};
const call = async (server: ReturnType<typeof mk>, name: string, args: object) => {
  const r: any = await server.handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  return { isError: !!r.result.isError, text: r.result.content[0].text as string };
};

describe('stravaMcp', () => {
  it('要約・週ごとの集計・間引き', () => {
    expect(summarizeActivity(act() as any)).toMatchObject({ distanceKm: 10, movingTime: '50:00', paceMinPerKm: '5:00', avgHeartrate: 151, elevationGainM: 52 });
    expect(summarizeActivity(act({ type: 'Ride', sport_type: 'Ride', average_speed: 8 }) as any)).toMatchObject({ avgSpeedKmh: 28.8 });
    // 2026-11-10 は火曜 → 週の始まりは 11-09（月）。日曜 11-15 も同じ週、翌月曜 11-16 は次の週。
    const w = weeklyTotals([act(), act({ start_date_local: '2026-11-15T23:00:00Z' }), act({ start_date_local: '2026-11-16T00:10:00Z' })] as any);
    expect(w.map((x) => [x.weekStart, x.count])).toEqual([['2026-11-16', 1], ['2026-11-09', 2]]);
    expect(downsample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4)).toEqual([1, 4, 7, 10]);
    expect(downsample([1, 2], 10)).toEqual([1, 2]);
  });
  it('ツール一覧は読み取り専用が既定、allowWrite で更新系が増える', async () => {
    const names = async (s: ReturnType<typeof mk>) => ((await s.handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' })) as any).result.tools.map((t: any) => t.name);
    expect(await names(mk(() => []))).not.toContain('strava_update_activity');
    expect(await names(mk(() => [], true))).toContain('strava_update_activity');
  });
  it('MCP 経由で一覧が取れ、トークン類は結果に含まれない', async () => {
    const s = mk((u) => (u.pathname.endsWith('/athlete/activities') ? [act(), act({ id: 2 })] : {}));
    const r = await call(s, 'strava_list_activities', { days: 7, limit: 5 });
    expect(r.isError).toBe(false);
    expect(JSON.parse(r.text)).toHaveLength(2);
    expect(r.text).not.toMatch(/SECRET|CSEC/);
  });
  it('不正な引数と API エラーは isError で返り、トークンは含まれない', async () => {
    const s = mk(() => []);
    expect((await call(s, 'strava_list_activities', { days: 9999 })).isError).toBe(true);
    expect((await call(s, 'strava_get_streams', { id: 1, keys: ['password'] })).isError).toBe(true);
    const failing = createMcpServer({ name: 't', version: '1' }, createStravaTools(new StravaClient({ clientId: 1, clientSecret: 'CSEC', tokens: { accessToken: SECRET, refreshToken: 'r', expiresAt: 1e12 }, now: () => 0, fetch: (async () => new Response('{"message":"Authorization Error"}', { status: 403 })) as any })));
    const r = await call(failing, 'strava_get_athlete', {});
    expect(r.isError).toBe(true); expect(r.text).not.toContain(SECRET);
  });
  it('ストリームは間引かれる', async () => {
    const s = mk(() => ({ heartrate: { data: Array.from({ length: 5000 }, (_, i) => i), original_size: 5000, series_type: 'time', resolution: 'high' } }));
    const r = JSON.parse((await call(s, 'strava_get_streams', { id: 1, keys: ['heartrate'], points: 50 })).text);
    expect(r.heartrate.data).toHaveLength(50); expect(r.heartrate.originalSize).toBe(5000);
  });
  it('トークンの保存は 0600、ローカル認可で保存まで通る（state の不一致は無視して待つ）', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'strava-'));
    const store = fileTokenStore(join(dir, 'sub', 't.json'));
    expect(await store.load()).toBeNull();
    let url = '';
    const fetchMock = (async () => json({ access_token: 'a', refresh_token: 'r', expires_at: 9, athlete: { id: 3 } })) as any;
    const p = authorizeLocally({ clientId: 1, clientSecret: 's', scopes: ['read', 'activity:read_all'], store, onUrl: (u) => (url = u), fetch: fetchMock });
    while (!url) await new Promise((r) => setTimeout(r, 5));
    const u = new URL(url); const redirect = u.searchParams.get('redirect_uri')!; const state = u.searchParams.get('state')!;
    expect((await fetch(`${redirect}?code=c&state=wrong&scope=read,activity:read_all`)).status).toBe(400); // 中断せず待ち続ける
    expect((await fetch(`${redirect}?code=c&state=${state}&scope=read,activity:read_all`)).status).toBe(200);
    expect(await p).toMatchObject({ accessToken: 'a' });
    expect(await store.load()).toMatchObject({ athleteId: 3 });
    expect(JSON.parse(readFileSync(join(dir, 'sub', 't.json'), 'utf8')).refreshToken).toBe('r');
    if (process.platform !== 'win32') expect(statSync(join(dir, 'sub', 't.json')).mode & 0o777).toBe(0o600);
  });
});
