import { describe, expect, it } from 'vitest';
import { GarminPersonalClient, GarminPersonalError, TOKEN_PATH, isoDate, jwtExpiration, looksLikeZip, splitDates } from './garminPersonalApi';

const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (exp: number) => `${b64({ alg: 'none' })}.${b64({ exp })}.sig`;
const json = (b: unknown, s = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status: s, headers: h });

/** キー → トークン、それ以外はデータ。呼び出しを記録する疑似サーバー。 */
const server = (data: (u: URL, headers: Headers) => Response, o: { exp?: number } = {}) => {
  const log: { url: string; auth: string | null; accept: string | null; method: string }[] = [];
  let tokens = 0;
  const fetch = (async (u: any, init: any = {}) => {
    const url = new URL(String(u)); const h = new Headers(init.headers);
    log.push({ url: url.pathname + url.search, auth: h.get('authorization'), accept: h.get('accept'), method: init.method ?? 'GET' });
    if (url.pathname === TOKEN_PATH) { tokens++; return new Response(jwt(o.exp ?? 10_000_000) + '\n', { status: 200 }); }
    return data(url, h);
  }) as any;
  return { fetch, log, get tokens() { return tokens; } };
};
const mk = (s: ReturnType<typeof server>, extra = {}) => new GarminPersonalClient({ apiKey: 'KEY', fetch: s.fetch, now: () => 0, ...extra });

describe('トークン', () => {
  it('キー → トークン（応答は JWT の文字列そのもの）。使い回し、期限前に取り直す', async () => {
    const s = server(() => json({ data: [] }), { exp: 1000 });
    const saved: number[] = [];
    let now = 0;
    const c = new GarminPersonalClient({ apiKey: 'KEY', fetch: s.fetch, now: () => now * 1000, onToken: (t) => { saved.push(t.expiresAt); } });
    await c.dailySummaries('2026-11-01', '2026-11-02'); await c.dailySummaries('2026-11-01', '2026-11-02');
    expect(s.tokens).toBe(1);
    expect(s.log[0]).toMatchObject({ method: 'POST', auth: 'ApiKey KEY' });
    expect(s.log[1]!.auth).toBe(`Bearer ${jwt(1000)}`);
    now = 800; await c.dailySummaries('2026-11-01', '2026-11-02'); // 残り 200 秒 < 300 秒 → 取り直し
    expect(s.tokens).toBe(2); expect(saved).toEqual([1000, 1000]);
  });
  it('並行でもトークン取得は 1 回。401 は 1 回だけ取り直して再試行', async () => {
    let n = 0;
    const s = server(() => (++n === 1 ? json({}, 401) : json({ ok: 1 })));
    const c = mk(s);
    expect(await c.get('/x')).toEqual({ ok: 1 }); expect(s.tokens).toBe(2);
    const s3 = server(() => json([])); const c3 = mk(s3); await Promise.all([c3.profileSettings(), c3.heartRateZones(), c3.activityTypes()]);
    expect(s3.tokens).toBe(1);
  });
  it('キーが無効なら分かりやすい例外（キーは文言に含めない）', async () => {
    const f = (async () => new Response('no', { status: 401 })) as any;
    const e: any = await new GarminPersonalClient({ apiKey: 'SECRETKEY', fetch: f }).dailySteps('2026-11-01', '2026-11-02').catch((x: any) => x);
    expect(e).toBeInstanceOf(GarminPersonalError); expect(e.message).toContain('新しいキー'); expect(JSON.stringify(e.message)).not.toContain('SECRETKEY');
    expect(() => new GarminPersonalClient({ apiKey: '' })).toThrow();
  });
  it('JWT の exp の読み取り', () => {
    expect(jwtExpiration(jwt(123))).toBe(123);
    expect(() => jwtExpiration('abc')).toThrow(); expect(() => jwtExpiration(`a.${b64({})}.c`)).toThrow(/exp/);
  });
});

describe('経路と日付', () => {
  it('公式クライアントと同じ経路・パラメーター', async () => {
    const s = server(() => json({}));
    const c = mk(s);
    await c.dailySteps('2026-11-01', '2026-11-07'); await c.sleep('2026-11-07'); await c.bodyBattery('2026-11-01', '2026-11-07', 4);
    await c.vo2max('2026-11-01', '2026-11-07', 'running'); await c.weightMeasurements('2026-11-01', '2026-11-07'); await c.hrv('2026-11-07');
    await c.searchActivities({ limit: 5, activityType: 'running', startDate: '2026-11-01' });
    const paths = s.log.slice(1).map((l) => l.url);
    expect(paths).toContain('/usersummary-service/stats/steps/daily/2026-11-01/2026-11-07');
    expect(paths).toContain('/sleep-service/sleep/dailySleep?date=2026-11-07');
    expect(paths).toContain('/wellness-service/wellness/bodyBattery/reports/daily?startDate=2026-11-01&endDate=2026-11-07&chunks=4');
    expect(paths).toContain('/metrics-service/metrics/maxmet/daily/2026-11-01/2026-11-07?sport=running');
    expect(paths).toContain('/weight-service/weight/range/2026-11-01/2026-11-07?includeAll=true');
    expect(paths).toContain('/hrv-service/hrv/2026-11-07');
    expect(paths).toContain('/activitylist-service/activities/search/activities?start=0&limit=5&startDate=2026-11-01&activityType=running');
  });
  it('存在しない日付・不正な ID・パスの注入を拒否する', async () => {
    const c = mk(server(() => json({})));
    expect(() => isoDate('2026-02-30')).toThrow(); expect(() => isoDate('2026-2-3')).toThrow(); expect(isoDate(new Date('2026-11-07T10:00:00Z'))).toBe('2026-11-07');
    expect(() => c.dailySteps('2026-11-01/../../x', '2026-11-02')).toThrow();
    for (const id of ['0', '-1', '1/../../x', '12a', '1.5', '']) await expect(c.getActivity(id)).rejects.toThrow();
  });
  it('期間の分割は両端を含み、端数も落とさない', () => {
    expect(splitDates('2026-11-01', '2026-11-10', 4)).toEqual([['2026-11-01', '2026-11-04'], ['2026-11-05', '2026-11-08'], ['2026-11-09', '2026-11-10']]);
    expect(splitDates('2026-11-01', '2026-11-01', 28)).toEqual([['2026-11-01', '2026-11-01']]);
    expect(() => splitDates('2026-11-02', '2026-11-01', 28)).toThrow();
  });
  it('rangeChunked は区間ごとに呼び、配列と { data } を連結する', async () => {
    const c = mk(server(() => json({})));
    const calls: string[] = [];
    const r = await c.rangeChunked(async (s, e) => { calls.push(`${s}~${e}`); return calls.length === 1 ? { data: [1, 2] } : [3]; }, '2026-11-01', '2026-11-10', 5);
    expect(calls).toEqual(['2026-11-01~2026-11-05', '2026-11-06~2026-11-10']); expect(r).toEqual([1, 2, 3]);
  });
});

describe('一覧・ダウンロード・再試行', () => {
  it('iterateActivities はページ終端と maxItems で止まる', async () => {
    const starts: number[] = [];
    const s = server((u) => { const st = Number(u.searchParams.get('start')); starts.push(st); return json(Array.from({ length: st < 4 ? 2 : 1 }, (_, i) => ({ activityId: st + i }))); });
    const all: unknown[] = []; for await (const a of mk(s).iterateActivities({ pageSize: 2 })) all.push((a as any).activityId);
    expect(all).toEqual([0, 1, 2, 3, 4]);
    const some: unknown[] = []; for await (const a of mk(s).iterateActivities({ pageSize: 2, maxItems: 3 })) some.push((a as any).activityId);
    expect(some).toEqual([0, 1, 2]);
  });
  it('ダウンロードは ZIP のバイト列（空・過大は例外）', async () => {
    const zip = new Uint8Array([0x50, 0x4b, 3, 4, 9]);
    const s = server(() => new Response(zip, { status: 200 }));
    const b = await mk(s).downloadActivity(123);
    expect(looksLikeZip(b)).toBe(true); expect(s.log.at(-1)!.accept).toContain('application/zip');
    await expect(mk(s).downloadActivity(123, { maxBytes: 2 })).rejects.toThrow(/大きすぎ/);
    await expect(mk(server(() => new Response(null, { status: 200 }))).downloadActivity(123)).rejects.toThrow(/空/);
  });
  it('429 は Retry-After に従い、上限で例外', async () => {
    const waits: number[] = []; let n = 0;
    const s = server(() => (++n < 2 ? json({}, 429, { 'retry-after': '2' }) : json({ ok: true })));
    expect(await mk(s, { sleep: async (ms: number) => { waits.push(ms); } }).get('/x')).toEqual({ ok: true }); expect(waits).toEqual([2000]);
    const e: any = await mk(server(() => json({}, 429)), { sleep: async () => {}, maxRetries: 1 }).get('/x').catch((x: any) => x);
    expect(e.status).toBe(429);
  });
});
