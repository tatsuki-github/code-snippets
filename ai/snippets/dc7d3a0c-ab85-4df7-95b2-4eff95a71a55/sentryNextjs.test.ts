import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Breadcrumb, ErrorEvent } from '@sentry/nextjs';
import { FILTERED, isSensitiveKey, scrubBreadcrumb, scrubEvent, scrubString, scrubTransaction, scrubValue, type TransactionEvent } from './sentryScrub';

// Sentry.init などは偽物にする（送信しない）。オプションの組み立てと個人情報の除去は本物を確かめる。
const init = vi.fn();
const setUser = vi.fn();
vi.mock('@sentry/nextjs', () => ({ init, setUser, captureRequestError: vi.fn(), captureRouterTransitionStart: vi.fn() }));
const { parseSampleRate, registerSentry, sentryOptions, setSentryUser, initSentryClient } = await import('./sentryNextjs');

const errorEvent = (over: Partial<ErrorEvent> = {}): ErrorEvent => ({ type: undefined, ...over });

describe('scrubString', () => {
  it('メール・Bearer / Basic・JWT・秘密のクエリを伏せる', () => {
    expect(scrubString('user taro.yamada+x@example.co.jp failed')).toBe(`user ${FILTERED} failed`);
    expect(scrubString('Authorization: Bearer abc.def-123')).toBe(`Authorization: Bearer ${FILTERED}`);
    expect(scrubString('Basic dXNlcjpwYXNz')).toBe(`Basic ${FILTERED}`);
    expect(scrubString('token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig_part')).toBe(`token ${FILTERED}`);
    expect(scrubString('/cb?code=XYZ&state=ok&api_key=K#top')).toBe(`/cb?code=${FILTERED}&state=ok&api_key=${FILTERED}#top`);
    expect(scrubString('ふつうの文')).toBe('ふつうの文');
  });
});

describe('isSensitiveKey / scrubValue', () => {
  it('秘密・個人情報のキーを判定する（telemetry のような誤検知はしない）', () => {
    for (const k of ['password', 'X-API-KEY', 'accessToken', 'client_secret', 'userEmail', 'phone_number', 'ip-address', 'sessionId', 'set-cookie']) expect(isSensitiveKey(k), k).toBe(true);
    for (const k of ['telemetry', 'hotel', 'status', 'orderId', 'mailbox_count']) expect(isSensitiveKey(k), k).toBe(false);
  });
  it('入れ子のオブジェクト・配列をたどって伏せ、深すぎる所は打ち切る', () => {
    expect(scrubValue({ a: { password: 'p', note: 'mail a@b.co', list: [{ token: 't' }, 'x@y.jp'] }, n: 1 })).toEqual({
      a: { password: FILTERED, note: `mail ${FILTERED}`, list: [{ token: FILTERED }, FILTERED] },
      n: 1,
    });
    let deep: Record<string, unknown> = { v: 1 };
    for (let i = 0; i < 12; i++) deep = { d: deep };
    expect(JSON.stringify(scrubValue(deep))).toContain(FILTERED);
  });
});

describe('scrubEvent（beforeSend）', () => {
  it('Cookie・認証ヘッダー・IP のヘッダーを消し、本文・クエリ・URL を伏せる', () => {
    const e = scrubEvent(errorEvent({
      request: {
        url: 'https://app.example.com/reset?token=abc&page=2',
        cookies: { sid: 's' },
        headers: { Authorization: 'Bearer t', Cookie: 'sid=s', 'X-Forwarded-For': '203.0.113.1', 'User-Agent': 'UA', 'X-Csrf-Token': 'c' },
        data: { email: 'a@b.co', password: 'p', items: 3 },
        query_string: 'token=abc&page=2',
        env: { SECRET: 'x' },
      },
    }));
    expect(e.request).toEqual({
      url: `https://app.example.com/reset?token=${FILTERED}&page=2`,
      headers: { 'User-Agent': 'UA' },
      data: { email: FILTERED, password: FILTERED, items: 3 },
      query_string: `token=${FILTERED}&page=2`,
    });
  });
  it('query_string がオブジェクト・配列でも伏せる', () => {
    expect(scrubEvent(errorEvent({ request: { query_string: { code: 'c', q: 'x@y.jp', page: '1' } } })).request?.query_string).toEqual({ code: FILTERED, q: FILTERED, page: '1' });
    expect(scrubEvent(errorEvent({ request: { query_string: [['sig', 's'], ['page', '1']] } })).request?.query_string).toEqual([['sig', FILTERED], ['page', '1']]);
  });
  it('ユーザーは id だけ残す（email・ip_address・username を消す）', () => {
    expect(scrubEvent(errorEvent({ user: { id: 'u_1', email: 'a@b.co', ip_address: '203.0.113.1', username: 'taro' } })).user).toEqual({ id: 'u_1' });
    expect(scrubEvent(errorEvent({ user: { email: 'a@b.co' } })).user).toEqual({});
  });
  it('例外のメッセージ・message・extra・contexts・tags・パンくずを伏せる', () => {
    const e = scrubEvent(errorEvent({
      message: 'failed for a@b.co',
      exception: { values: [{ type: 'Error', value: 'invalid token eyJabcdefgh.eyJabcdefgh.sig for x@y.jp' }] },
      extra: { apiKey: 'k', count: 1 },
      contexts: { order: { customer_email: 'c@d.jp', total: 100 } },
      tags: { feature: 'checkout', mail: 'a@b.co' },
      breadcrumbs: [{ category: 'console', level: 'debug', message: 'x' }, { category: 'fetch', data: { url: '/api?token=t' } }],
    }));
    expect(e.message).toBe(`failed for ${FILTERED}`);
    expect(e.exception?.values?.[0]?.value).toBe(`invalid token ${FILTERED} for ${FILTERED}`);
    expect(e.extra).toEqual({ apiKey: FILTERED, count: 1 });
    expect(e.contexts).toEqual({ order: { customer_email: FILTERED, total: 100 } });
    expect(e.tags).toEqual({ feature: 'checkout', mail: FILTERED });
    expect(e.breadcrumbs).toEqual([{ category: 'fetch', data: { url: `/api?token=${FILTERED}` } }]);
  });
  it('request も user もないイベントはそのまま通す', () => {
    expect(scrubEvent(errorEvent({ level: 'error' }))).toEqual({ type: undefined, level: 'error' });
  });
});

describe('scrubTransaction / scrubBreadcrumb', () => {
  it('トランザクションの名前・span の説明と属性を伏せる', () => {
    const t = scrubTransaction({
      type: 'transaction',
      transaction: 'GET /users/a@b.co',
      spans: [{ span_id: '1', trace_id: '2', start_timestamp: 0, description: 'GET https://api/x?api_key=K', data: { 'http.query': 'token=t', authorization: 'Bearer x' } }],
    } as unknown as TransactionEvent);
    expect(t.transaction).toBe(`GET /users/${FILTERED}`);
    expect(t.spans?.[0]?.description).toBe(`GET https://api/x?api_key=${FILTERED}`);
    expect(t.spans?.[0]?.data).toMatchObject({ authorization: FILTERED });
  });
  it('console.debug は捨て、それ以外は message と data を伏せる', () => {
    expect(scrubBreadcrumb({ category: 'console', level: 'debug', message: 'x' })).toBeNull();
    const b: Breadcrumb = { category: 'ui.click', message: 'clicked a@b.co', data: { password: 'p' } };
    expect(scrubBreadcrumb(b)).toEqual({ category: 'ui.click', message: `clicked ${FILTERED}`, data: { password: FILTERED } });
    expect(scrubBreadcrumb({ category: 'navigation' })).toEqual({ category: 'navigation' });
  });
});

describe('sentryOptions', () => {
  it('DSN がなければ送らない。本番の tracesSampleRate は既定 0.1', () => {
    expect(sentryOptions('nodejs', { NODE_ENV: 'production' })).toMatchObject({ enabled: false, environment: 'production', tracesSampleRate: 0.1 });
    expect(sentryOptions('nodejs', { SENTRY_DSN: 'https://k@o1.ingest.sentry.io/1', NODE_ENV: 'development' })).toMatchObject({ enabled: true, tracesSampleRate: 1 });
  });
  it('ブラウザは NEXT_PUBLIC_ の DSN だけを使う（サーバーの DSN を漏らさない）', () => {
    expect(sentryOptions('browser', { SENTRY_DSN: 'https://server' })).toMatchObject({ dsn: undefined, enabled: false });
    expect(sentryOptions('browser', { NEXT_PUBLIC_SENTRY_DSN: 'https://public' })).toMatchObject({ dsn: 'https://public', enabled: true });
  });
  it('environment と release の優先順（SENTRY_* → Vercel → NODE_ENV）', () => {
    expect(sentryOptions('edge', { SENTRY_ENVIRONMENT: 'staging', VERCEL_ENV: 'preview', VERCEL_GIT_COMMIT_SHA: 'abc' })).toMatchObject({ environment: 'staging', release: 'abc' });
    expect(sentryOptions('edge', { VERCEL_ENV: 'preview', SENTRY_RELEASE: 'v1.2.3', VERCEL_GIT_COMMIT_SHA: 'abc' })).toMatchObject({ environment: 'preview', release: 'v1.2.3' });
  });
  it('個人情報を集めない設定と beforeSend を付ける', () => {
    const o = sentryOptions('nodejs', { SENTRY_DSN: 'x' })!;
    expect(o).toMatchObject({ dataCollection: { userInfo: false, cookies: false, httpBodies: [] } });
    const sent = o.beforeSend!(errorEvent({ user: { id: '1', email: 'a@b.co' } }), {});
    expect(sent).toEqual({ type: undefined, user: { id: '1' } });
  });
  it('parseSampleRate は 0〜1 以外・数でないなら既定', () => {
    expect(parseSampleRate('0.25', 1)).toBe(0.25);
    expect(parseSampleRate('0', 1)).toBe(0);
    expect(parseSampleRate('1.5', 0.1)).toBe(0.1);
    expect(parseSampleRate('abc', 0.1)).toBe(0.1);
    expect(parseSampleRate(' ', 0.1)).toBe(0.1);
  });
});

describe('registerSentry / initSentryClient / setSentryUser', () => {
  beforeEach(() => vi.clearAllMocks());
  it('NEXT_RUNTIME が nodejs / edge のときだけ init する', () => {
    registerSentry({ NEXT_RUNTIME: 'nodejs', SENTRY_DSN: 'x' });
    registerSentry({ NEXT_RUNTIME: 'edge', SENTRY_DSN: 'x' });
    registerSentry({});
    expect(init).toHaveBeenCalledTimes(2);
    expect(init.mock.calls[1]![0]).toMatchObject({ initialScope: { tags: { runtime: 'edge' } } });
  });
  it('ブラウザの init と、ユーザーは id だけ付ける', () => {
    initSentryClient({ NEXT_PUBLIC_SENTRY_DSN: 'https://public' });
    expect(init.mock.calls[0]![0]).toMatchObject({ dsn: 'https://public', initialScope: { tags: { runtime: 'browser' } } });
    setSentryUser('u_1');
    setSentryUser(null);
    expect(setUser.mock.calls).toEqual([[{ id: 'u_1' }], [null]]);
  });
});

describe('sentryBuildOptions（next.config）', () => {
  it('認証トークンなどがなければソースマップのアップロードを止める', async () => {
    vi.doMock('@sentry/nextjs/config', () => ({ withSentryConfig: (c: unknown) => c }));
    const { sentryBuildOptions } = await import('./sentryNextConfig');
    expect(sentryBuildOptions({}).sourcemaps).toEqual({ disable: true, deleteSourcemapsAfterUpload: true });
    expect(sentryBuildOptions({ SENTRY_AUTH_TOKEN: 't', SENTRY_ORG: 'o', SENTRY_PROJECT: 'p', VERCEL_GIT_COMMIT_SHA: 'abc' })).toMatchObject({
      sourcemaps: { disable: false }, release: { name: 'abc' }, tunnelRoute: '/monitoring',
    });
    expect(sentryBuildOptions({ SENTRY_TUNNEL_ROUTE: 'false' }).tunnelRoute).toBeUndefined();
  });
});
