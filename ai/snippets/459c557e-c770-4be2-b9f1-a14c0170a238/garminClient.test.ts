import { describe, expect, it } from 'vitest';
import { GarminClient, GarminError, buildAuthorizeUrl, exchangeCode, generatePkce, parseCallback, parseWebhook, pullCallback, splitRange, summarizeActivity, summarizeDaily, summarizeSleep, type GarminTokens } from './garminClient';

const json = (b: unknown, status = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: h });
const tk = (o: Partial<GarminTokens> = {}): GarminTokens => ({ accessToken: 'old', refreshToken: 'r1', expiresAt: 1000, ...o });
const app = { clientId: 'cid', clientSecret: 'sec' };

describe('OAuth + PKCE', () => {
  it('PKCE は RFC 7636 の例と同じ変換で、認可 URL に S256 が入る', async () => {
    const { verifier, challenge } = await generatePkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const expected = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(challenge).toBe(expected);
    const u = new URL(buildAuthorizeUrl({ clientId: 'cid', redirectUri: 'https://a/cb', state: 's', codeChallenge: challenge }));
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(() => buildAuthorizeUrl({ clientId: 'c', redirectUri: 'x', state: '', codeChallenge: 'c' })).toThrow();
    expect(parseCallback('/cb?code=c&state=s', 's').code).toBe('c');
    expect(() => parseCallback('/cb?code=c&state=bad', 's')).toThrow(/state/);
    expect(() => parseCallback('/cb?error=access_denied&state=s', 's')).toThrow(/拒否/);
  });
  it('コード交換は verifier を送り、有効期限を絶対時刻にする', async () => {
    let body = '';
    const t = await exchangeCode({ ...app, code: 'c', codeVerifier: 'v', redirectUri: 'https://a/cb', now: () => 10_000, fetch: (async (_u: any, i: any) => { body = String(i.body); return json({ access_token: 'a', refresh_token: 'r', expires_in: 100, refresh_token_expires_in: 1000 }); }) as any });
    expect(t).toMatchObject({ accessToken: 'a', expiresAt: 110, refreshExpiresAt: 1010 });
    expect(body).toContain('code_verifier=v');
    await expect(exchangeCode({ ...app, code: 'c', codeVerifier: 'v', redirectUri: 'x', fetch: (async () => json({}, 400)) as any })).rejects.toBeInstanceOf(GarminError);
  });
});

describe('GarminClient', () => {
  it('区間は 24 時間ずつに分かれ、端数も落とさない', () => {
    expect(splitRange(0, 86400 * 2 + 10)).toEqual([[0, 86400], [86400, 172800], [172800, 172810]]);
    expect(() => splitRange(5, 5)).toThrow();
  });
  it('fetchRange は区間ごとに呼んで連結する', async () => {
    const calls: string[] = [];
    const g = new GarminClient({ ...app, tokens: tk({ expiresAt: 1e9 }), now: () => 0, fetch: (async (u: any) => { const p = new URL(String(u)); calls.push(`${p.pathname}?${p.searchParams.get('uploadStartTimeInSeconds')}-${p.searchParams.get('uploadEndTimeInSeconds')}`); return json([{ n: calls.length }]); }) as any });
    expect(await g.fetchRange('dailies', 0, 100000)).toEqual([{ n: 1 }, { n: 2 }]);
    expect(calls[0]).toContain('/dailies?0-86400');
  });
  it('更新は同時でも 1 回、保存失敗なら採用しない、401 は 1 回だけ更新して再試行', async () => {
    let refreshes = 0;
    const f = (async (u: any) => (String(u).includes('oauth/token') ? (refreshes++, json({ access_token: 'new', refresh_token: 'r2', expires_in: 3600 })) : json([]))) as any;
    const saved: GarminTokens[] = [];
    const g = new GarminClient({ ...app, tokens: tk(), now: () => 990_000, fetch: f, onTokens: (t) => { saved.push(t); } });
    await Promise.all([g.fetchRange('dailies', 0, 10), g.fetchRange('dailies', 0, 10)]);
    expect(refreshes).toBe(1); expect(saved[0]!.refreshToken).toBe('r2');
    const bad = new GarminClient({ ...app, tokens: tk(), now: () => 990_000, fetch: f, onTokens: () => { throw new Error('db down'); } });
    await expect(bad.refresh()).rejects.toThrow('db down');
    expect(bad.currentTokens.refreshToken).toBe('r1');
    let n = 0;
    const g401 = new GarminClient({ ...app, tokens: tk({ expiresAt: 1e9 }), now: () => 0, fetch: (async (u: any) => (String(u).includes('oauth/token') ? json({ access_token: 'x', refresh_token: 'r', expires_in: 3600 }) : ++n === 1 ? json({}, 401) : json({ userId: 'u1' }))) as any });
    expect(await g401.getUserId()).toBe('u1');
  });
  it('429 は Retry-After に従って再試行し、上限を超えたら isRateLimited の例外', async () => {
    const waits: number[] = []; let n = 0;
    const mk = (limit: boolean) => new GarminClient({ ...app, tokens: tk({ expiresAt: 1e9 }), now: () => 0, sleep: async (ms) => { waits.push(ms); }, fetch: (async () => (limit || ++n < 2 ? json({}, 429, { 'retry-after': '3' }) : json({ userId: 'u' }))) as any });
    expect(await mk(false).getUserId()).toBe('u'); expect(waits).toEqual([3000]);
    const e = await mk(true).getUserId().catch((x) => x);
    expect(e.isRateLimited).toBe(true);
  });
  it('backfill は 90 日ずつ', async () => {
    let n = 0;
    const g = new GarminClient({ ...app, tokens: tk({ expiresAt: 1e9 }), now: () => 0, fetch: (async () => { n++; return new Response(null, { status: 202 }); }) as any });
    expect(await g.backfill('dailies', 0, 200 * 86400)).toBe(3); expect(n).toBe(3);
  });
});

describe('Webhook・要約', () => {
  it('push を 1 件ずつに展開し、不正な形は拒否する', () => {
    const items = parseWebhook({ dailies: [{ userId: 'u1', userAccessToken: 't', calendarDate: '2026-11-10', steps: 9000 }], sleeps: [{ userId: 'u2', callbackURL: 'https://apis.garmin.com/x' }] });
    expect(items).toHaveLength(2); expect(items[0]).toMatchObject({ type: 'dailies', userId: 'u1', data: { steps: 9000 } });
    expect(() => parseWebhook([])).toThrow(); expect(() => parseWebhook({ dailies: [{ steps: 1 }] })).toThrow(/userId/);
  });
  it('callbackURL は Garmin の HTTPS ホスト以外を取得しない（SSRF 防止）', async () => {
    let called = 0; const f = (async () => { called++; return json([1]); }) as any;
    const item = (callbackURL: string) => ({ type: 'dailies', userId: 'u', userAccessToken: 't', callbackURL, data: {} });
    expect(await pullCallback(item('https://apis.garmin.com/wellness-api/rest/dailies?x=1'), { fetch: f })).toEqual([1]);
    for (const bad of ['http://apis.garmin.com/a', 'https://evil.example.com/a', 'https://apis.garmin.com.evil.com/a', 'https://169.254.169.254/latest']) await expect(pullCallback(item(bad), { fetch: f })).rejects.toThrow();
    expect(called).toBe(1);
  });
  it('要約は欠けた項目を含めない', () => {
    expect(summarizeDaily({ calendarDate: '2026-11-10', steps: 9000, distanceInMeters: 6543, restingHeartRateInBeatsPerMinute: 52 })).toEqual({ date: '2026-11-10', steps: 9000, distanceKm: 6.54, restingHr: 52 });
    expect(summarizeSleep({ calendarDate: 'd', durationInSeconds: 27000, deepSleepDurationInSeconds: 5400 })).toEqual({ date: 'd', total: '7h30m', deep: '1h30m' });
    expect(summarizeActivity({ summaryId: 'a1', activityType: 'RUNNING', startTimeInSeconds: 0, startTimeOffsetInSeconds: 32400, durationInSeconds: 3000, distanceInMeters: 10000 })).toMatchObject({ startLocal: '1970-01-01T09:00:00', duration: '0h50m', distanceKm: 10 });
  });
});
