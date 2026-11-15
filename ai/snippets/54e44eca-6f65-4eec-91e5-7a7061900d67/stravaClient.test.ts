import { describe, expect, it } from 'vitest';
import { StravaClient, StravaError, buildAuthorizeUrl, decodePolyline, exchangeCode, formatDuration, paceMinPerKm, parseCallback, parseRateLimit, parseWebhookEvent, webhookChallenge, type StravaTokens } from './stravaClient';

const json = (b: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers });
const tokens = (over: Partial<StravaTokens> = {}): StravaTokens => ({ accessToken: 'old', refreshToken: 'r1', expiresAt: 1000, ...over });
const opts = { clientId: 1, clientSecret: 's' };

describe('OAuth', () => {
  it('認可 URL と callback の検証', () => {
    const u = new URL(buildAuthorizeUrl({ clientId: 1, redirectUri: 'https://a/cb', scopes: ['read', 'activity:read_all'], state: 'x' }));
    expect(u.searchParams.get('scope')).toBe('read,activity:read_all');
    expect(() => buildAuthorizeUrl({ clientId: 1, redirectUri: 'x', scopes: [], state: '' })).toThrow();
    expect(parseCallback('/cb?code=c&state=x&scope=read,activity:read_all', 'x', ['activity:read_all']).code).toBe('c');
    expect(() => parseCallback('/cb?code=c&state=bad', 'x')).toThrow(/state/);
    expect(() => parseCallback('/cb?error=access_denied&state=x', 'x')).toThrow(/拒否/);
    expect(() => parseCallback('/cb?code=c&state=x&scope=read', 'x', ['activity:read_all'])).toThrow(/スコープ/);
  });
  it('コード交換', async () => {
    let body = '';
    const t = await exchangeCode({ ...opts, code: 'c', fetch: (async (_u: any, init: any) => { body = String(init.body); return json({ access_token: 'a', refresh_token: 'r', expires_at: 5, athlete: { id: 9 } }); }) as any });
    expect(t).toMatchObject({ accessToken: 'a', refreshToken: 'r', athleteId: 9 });
    expect(body).toContain('grant_type=authorization_code');
    await expect(exchangeCode({ ...opts, code: 'c', fetch: (async () => json({ message: 'bad' }, 400)) as any })).rejects.toBeInstanceOf(StravaError);
  });
});

describe('StravaClient', () => {
  it('失効間近なら更新し、同時呼び出しでも更新は 1 回・保存してから採用する', async () => {
    let refreshes = 0; const saved: StravaTokens[] = []; const auth: string[] = [];
    const f = (async (u: any, init: any) => {
      if (String(u).includes('/oauth/token')) { refreshes++; return json({ access_token: 'new', refresh_token: 'r2', expires_at: 99999 }); }
      auth.push(init.headers.authorization); return json([]);
    }) as any;
    const c = new StravaClient({ ...opts, tokens: tokens(), fetch: f, now: () => 990_000, onTokens: (t) => { saved.push(t); } });
    await Promise.all([c.listActivities(), c.listActivities()]);
    expect(refreshes).toBe(1);
    expect(saved[0]).toMatchObject({ refreshToken: 'r2' });
    expect(auth).toEqual(['Bearer new', 'Bearer new']);
  });
  it('保存に失敗したら新しいトークンを採用しない', async () => {
    const f = (async () => json({ access_token: 'new', refresh_token: 'r2', expires_at: 99999 })) as any;
    const c = new StravaClient({ ...opts, tokens: tokens(), fetch: f, now: () => 990_000, onTokens: () => { throw new Error('db down'); } });
    await expect(c.refresh()).rejects.toThrow('db down');
    expect(c.currentTokens.refreshToken).toBe('r1');
  });
  it('401 は 1 回だけ更新して再試行する', async () => {
    let calls = 0;
    const f = (async (u: any) => {
      if (String(u).includes('/oauth/token')) return json({ access_token: 'fresh', refresh_token: 'r2', expires_at: 99999 });
      return ++calls === 1 ? json({ message: 'Authorization Error' }, 401) : json({ id: 1 });
    }) as any;
    const c = new StravaClient({ ...opts, tokens: tokens({ expiresAt: 99999 }), fetch: f, now: () => 0 });
    expect(await c.getAthlete()).toMatchObject({ id: 1 });
    expect(calls).toBe(2);
  });
  it('ページングは per_page 未満で終わり、maxItems で打ち切る', async () => {
    const pages: number[] = [];
    const f = (async (u: any) => {
      const p = Number(new URL(String(u)).searchParams.get('page')); pages.push(p);
      return json(Array.from({ length: p < 3 ? 2 : 1 }, (_, i) => ({ id: p * 10 + i })));
    }) as any;
    const mk = () => new StravaClient({ ...opts, tokens: tokens({ expiresAt: 99999 }), fetch: f, now: () => 0 });
    const all: number[] = []; for await (const a of mk().iterateActivities({ perPage: 2 })) all.push(a.id);
    expect(all).toEqual([10, 11, 20, 21, 30]);
    const some: number[] = []; for await (const a of mk().iterateActivities({ perPage: 2, maxItems: 3 })) some.push(a.id);
    expect(some).toEqual([10, 11, 20]);
  });
  it('レート制限を読み取り、上限間近は送信せず、429 を判別できる', async () => {
    expect(parseRateLimit(new Headers({ 'x-ratelimit-limit': '200,2000', 'x-ratelimit-usage': '10,50' }))).toEqual({ limit: [200, 2000], usage: [10, 50] });
    let sent = 0;
    const f = (async () => { sent++; return json({ message: 'Rate Limit Exceeded' }, 429, { 'x-ratelimit-limit': '200,2000', 'x-ratelimit-usage': '199,300' }); }) as any;
    const c = new StravaClient({ ...opts, tokens: tokens({ expiresAt: 99999 }), fetch: f, now: () => 0 });
    const e = await c.getAthlete().catch((x) => x);
    expect(e).toBeInstanceOf(StravaError); expect(e.isRateLimited).toBe(true);
    await expect(c.getAthlete()).rejects.toThrow(/レート制限/);
    expect(sent).toBe(1);
  });
});

describe('Webhook・整形', () => {
  it('検証と本文のチェック', () => {
    expect(webhookChallenge(new URLSearchParams('hub.mode=subscribe&hub.verify_token=t&hub.challenge=abc'), 't')).toEqual({ 'hub.challenge': 'abc' });
    expect(webhookChallenge({ 'hub.mode': 'subscribe', 'hub.verify_token': 'x', 'hub.challenge': 'abc' }, 't')).toBeNull();
    const ev = { object_type: 'activity', object_id: 1, aspect_type: 'create', owner_id: 2, subscription_id: 7, event_time: 1 };
    expect(parseWebhookEvent(ev, 7).object_id).toBe(1);
    expect(() => parseWebhookEvent(ev, 8)).toThrow(/subscription_id/);
    expect(() => parseWebhookEvent({ foo: 1 }, 7)).toThrow();
  });
  it('時間・ペース・ポリライン', () => {
    expect(formatDuration(3723)).toBe('1:02:03'); expect(formatDuration(307)).toBe('5:07');
    expect(paceMinPerKm(1000 / 330)).toBe('5:30'); expect(paceMinPerKm(0)).toBeNull();
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]); // Google 公式の例
    expect(() => decodePolyline('_p~iF~ps|')).toThrow();
  });
});
