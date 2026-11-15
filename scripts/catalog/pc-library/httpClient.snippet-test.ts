import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CircuitOpenError, GraphQLError, HttpError, NetworkError, createCircuitBreaker, createHttpClient, createRateLimiter, graphql, paginate, parseLinkNext, parseRetryAfter, redactHeaders, type HttpClientOptions,
} from './httpClient';
import { startMockServer, type MockServer } from './mockServer';

let mock: MockServer;
beforeEach(async () => { mock = await startMockServer(); });
afterEach(async () => { await mock.close(); });

/** 待ち時間を記録して、実際には待たない。乱数は固定（上限の半分）。 */
const fast = (extra: Partial<HttpClientOptions> = {}) => {
  const waits: number[] = [];
  const client = createHttpClient({ baseUrl: mock.url, sleep: async (ms) => { waits.push(ms); }, random: () => 0.5, ...extra });
  return { client, waits };
};

describe('parseRetryAfter / parseLinkNext / redactHeaders', () => {
  it('秒数・HTTP 日付・不正な値', () => {
    expect(parseRetryAfter('120')).toBe(120_000);
    expect(parseRetryAfter(' 5 ')).toBe(5000);
    expect(parseRetryAfter('0')).toBe(0);
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:30 GMT', Date.parse('Wed, 21 Oct 2026 07:28:00 GMT'))).toBe(30_000);
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:30 GMT', Date.parse('Thu, 22 Oct 2026 07:28:00 GMT'))).toBe(0); // 過去は 0
    for (const bad of [null, undefined, '', 'abc', '-5', '1.5']) expect(parseRetryAfter(bad as never)).toBeNull();
    expect(parseRetryAfter('99999999999999')).toBeLessThanOrEqual(2 ** 31 * 1000);
  });
  it('Link ヘッダーの rel=next（引用符・複数の rel・コンマを含む URL）', () => {
    expect(parseLinkNext('<https://x/p2>; rel="next", <https://x/p9>; rel="last"')).toBe('https://x/p2');
    expect(parseLinkNext('<https://x/p1>; rel="prev"')).toBeNull();
    expect(parseLinkNext('<https://x/p9>; rel="last", <https://x/p2>; rel=next')).toBe('https://x/p2');
    expect(parseLinkNext('<https://x/p2?a=1,2>; rel="next"')).toBe('https://x/p2?a=1,2');
    expect(parseLinkNext('<https://x/p2>; rel="prev next"')).toBe('https://x/p2');
    expect(parseLinkNext('<https://x/p2>; rel="nextpage"')).toBeNull();
    expect(parseLinkNext(null)).toBeNull();
    expect(parseLinkNext('garbage')).toBeNull();
  });
  it('秘密のヘッダーを伏せる', () => {
    expect(redactHeaders({ Authorization: 'Bearer x', 'X-Api-Key': 'k', Cookie: 'a=1', Accept: 'json' })).toEqual({ Authorization: '[伏せました]', 'X-Api-Key': '[伏せました]', Cookie: '[伏せました]', Accept: 'json' });
    expect(redactHeaders(new Headers({ authorization: 'x', a: 'b' }))).toEqual({ authorization: '[伏せました]', a: 'b' });
  });
});

describe('再試行（実際の HTTP サーバーで）', () => {
  it('503 → 503 → 200: 指数バックオフ（上限が倍々・ジッターは乱数 0.5）で再試行し、試行回数を返す', async () => {
    mock.on('GET', '/x', [{ status: 503 }, { status: 503 }, { json: { ok: true } }]);
    const { client, waits } = fast({ retry: { baseMs: 100, maxMs: 10_000 } });
    const res = await client.get<{ ok: boolean }>('/x');
    expect([res.status, res.data, res.attempts]).toEqual([200, { ok: true }, 3]);
    expect(waits).toEqual([50, 100]); // 0.5 × (100, 200)
    expect(mock.requests).toHaveLength(3);
  });
  it('Retry-After（秒・日付）に従う。maxMs で頭打ち。408・425・429・500・502・504 も再試行、404・400・401 は再試行しない', async () => {
    mock.on('GET', '/ra', [{ status: 429, headers: { 'retry-after': '3' } }, { status: 429, headers: { 'retry-after': '9999' } }, { body: 'ok' }]);
    const { client, waits } = fast({ retry: { maxMs: 20_000 } });
    expect((await client.get('/ra')).data).toBe('ok');
    expect(waits).toEqual([3000, 20_000]);
    for (const status of [408, 425, 500, 502, 504]) {
      mock.on('GET', `/s${status}`, [{ status }, { body: 'ok' }]);
      expect((await client.get(`/s${status}`)).attempts).toBe(2);
    }
    for (const status of [400, 401, 403, 404, 422]) {
      mock.on('GET', `/n${status}`, { status, json: { error: 'x' } });
      await expect(client.get(`/n${status}`)).rejects.toMatchObject({ name: 'HttpError', status, attempts: 1 });
    }
  });
  it('retries を使い切ったら最後の HttpError（本文つき）。retry: false なら再試行しない', async () => {
    mock.on('GET', '/down', { status: 502, body: 'bad gateway body' });
    const { client } = fast({ retry: { retries: 2 } });
    const err = await client.get('/down').catch((e) => e);
    expect(err).toBeInstanceOf(HttpError);
    expect([err.status, err.body, err.attempts]).toEqual([502, 'bad gateway body', 3]);
    expect(mock.requests).toHaveLength(3);
    mock.reset();
    mock.on('GET', '/down', { status: 502 });
    const { client: c2 } = fast({ retry: false });
    await expect(c2.get('/down')).rejects.toMatchObject({ attempts: 1 });
    expect(mock.requests).toHaveLength(1);
  });
  it('POST は再試行しない（二重に作られるため）。冪等キーを付けたときだけ再試行し、同じキーを送る', async () => {
    mock.on('POST', '/orders', [{ status: 503 }, { status: 503 }, { status: 201, json: { id: 1 } }]);
    const { client } = fast();
    await expect(client.post('/orders', { json: { a: 1 } })).rejects.toMatchObject({ status: 503, attempts: 1 });
    expect(mock.requests).toHaveLength(1);
    mock.reset();
    mock.on('POST', '/orders', [{ status: 503 }, { status: 503 }, { status: 201, json: { id: 1 } }]);
    const res = await client.post('/orders', { json: { a: 1 }, idempotencyKey: 'key-123' });
    expect([res.status, res.attempts]).toEqual([201, 3]);
    expect(mock.requests.map((r) => r.headers['idempotency-key'])).toEqual(['key-123', 'key-123', 'key-123']);
    expect(mock.requests.map((r) => r.body)).toEqual(['{"a":1}', '{"a":1}', '{"a":1}']); // 本文も同じ
    mock.reset();
    mock.on('POST', '/o2', [{ status: 503 }, { status: 200 }]);
    await client.post('/o2', { json: {}, idempotencyKey: true });
    const keys = mock.requests.map((r) => r.headers['idempotency-key'] as string);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
    // methods で POST を許す設定も可能
    mock.on('POST', '/o3', [{ status: 503 }, { status: 200 }]);
    expect((await fast({ retry: { methods: ['POST'] } }).client.post('/o3')).attempts).toBe(2);
  });
  it('通信エラー（接続を切られる）は再試行し、使い切ったら NetworkError', async () => {
    mock.on('GET', '/flaky', [{ drop: true }, { json: { ok: 1 } }]);
    const { client } = fast();
    expect((await client.get('/flaky')).attempts).toBe(2);
    mock.on('GET', '/dead', { drop: true });
    const err = await fast({ retry: { retries: 1 } }).client.get('/dead').catch((e) => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect([err.attempts, err.timedOut]).toEqual([2, false]);
  });
  it('タイムアウト: 1 回ごと。再試行され、timedOut が立つ', async () => {
    mock.on('GET', '/slow', { delayMs: 400, body: 'late' });
    const { client } = fast({ timeoutMs: 80, retry: { retries: 1 } });
    const t = Date.now();
    const err = await client.get('/slow').catch((e) => e);
    expect(err).toBeInstanceOf(NetworkError);
    expect([err.timedOut, err.attempts, err.message]).toEqual([true, 2, 'タイムアウトしました（80ms）']);
    expect(Date.now() - t).toBeLessThan(1500);
    mock.on('GET', '/trickle', { body: 'abcdefghij', trickleMs: 60 }); // 本文の読み込み中もタイムアウトする
    await expect(fast({ timeoutMs: 150, retry: false }).client.get('/trickle')).rejects.toMatchObject({ timedOut: true });
    mock.on('GET', '/ok', [{ delayMs: 300 }, { json: 1 }]);
    expect((await client.get('/ok', { timeoutMs: 1000 })).data).toBe(''); // リクエストごとの上書き（遅くても待つ。本文は空）
  });
  it('呼び出し側の中断（AbortSignal）は再試行せずに、その理由で終わる。待ち時間の最中でも', async () => {
    mock.on('GET', '/slow', { delayMs: 500, body: 'x' });
    const ctl = new AbortController();
    const p = fast().client.get('/slow', { signal: ctl.signal });
    setTimeout(() => ctl.abort(new Error('user cancelled')), 50);
    await expect(p).rejects.toThrow('user cancelled');
    expect(mock.requests).toHaveLength(1);
    mock.on('GET', '/503', { status: 503 });
    const ctl2 = new AbortController();
    const client = createHttpClient({ baseUrl: mock.url, sleep: (_ms, s) => new Promise((_, rej) => { setTimeout(() => ctl2.abort(new Error('during backoff')), 10); s?.addEventListener('abort', () => rej(s.reason)); }) });
    await expect(client.get('/503', { signal: ctl2.signal })).rejects.toThrow('during backoff');
    await expect(fast().client.get('/503', { signal: AbortSignal.abort(new Error('already')) })).rejects.toThrow('already');
  });
});

describe('リクエストと応答', () => {
  it('JSON・ヘッダー・クエリ（配列・null・undefined・特殊文字）・既定ヘッダーの上書き・baseUrl の末尾スラッシュ', async () => {
    mock.on('POST', '/api/items', { json: { ok: true } });
    const client = createHttpClient({ baseUrl: `${mock.url}/api/`, headers: { 'x-app': 'a', accept: 'text/plain' } });
    await client.post('/items', { json: { name: '日本語' }, query: { q: 'a b&c=d', tags: ['x', 'y'], skip: null, none: undefined, n: 0, f: false }, headers: { 'x-app': 'override' } });
    const r = mock.requests[0]!;
    expect(r.query).toEqual({ q: 'a b&c=d', tags: ['x', 'y'], n: '0', f: 'false' });
    expect(r.headers).toMatchObject({ 'x-app': 'override', 'content-type': 'application/json', accept: 'text/plain' });
    expect(JSON.parse(r.body)).toEqual({ name: '日本語' });
  });
  it('応答の解析: JSON・テキスト・空・壊れた JSON（auto はテキスト、json 指定は NetworkError）・arrayBuffer・204', async () => {
    const { client } = fast();
    mock.on('GET', '/j', { json: { a: 1 } });
    mock.on('GET', '/t', { body: 'plain', headers: { 'content-type': 'text/plain' } });
    mock.on('GET', '/e', { status: 204 });
    mock.on('GET', '/bad', { body: '{broken', headers: { 'content-type': 'application/json' } });
    mock.on('GET', '/bin', { body: new Uint8Array([1, 2, 3]) });
    expect((await client.get('/j')).data).toEqual({ a: 1 });
    expect((await client.get('/t')).data).toBe('plain');
    expect([(await client.get('/e')).status, (await client.get('/e')).data]).toEqual([204, '']);
    expect((await client.get('/bad')).data).toBe('{broken');
    await expect(client.get('/bad', { parse: 'json' })).rejects.toBeInstanceOf(NetworkError);
    expect(new Uint8Array((await client.get<ArrayBuffer>('/bin', { parse: 'arrayBuffer' })).data)).toEqual(new Uint8Array([1, 2, 3]));
    expect((await client.get('/j', { parse: 'text' })).data).toBe('{"a":1}');
  });
  it('エラーの応答: 本文は 2000 文字まで。throwOnError: false なら例外にしない。メッセージに URL の query（秘密）を含めない', async () => {
    mock.on('GET', '/err', { status: 400, body: 'e'.repeat(5000) });
    const { client } = fast();
    const err = await client.get('/err', { query: { api_key: 'SECRET123' } }).catch((e) => e);
    expect(err.body).toHaveLength(2000);
    expect(err.message).not.toContain('SECRET123');
    const res = await client.get('/err', { throwOnError: false });
    expect(res.status).toBe(400);
  });
  it('応答が上限を超えたら読むのをやめて NetworkError（再試行しない）', async () => {
    mock.on('GET', '/big', { body: 'x'.repeat(100_000) });
    const { client } = fast({ maxResponseBytes: 10_000 });
    await expect(client.get('/big')).rejects.toThrow(/大きすぎ/);
    expect(mock.requests).toHaveLength(1);
  });
  it('baseUrl と別のオリジン・別のスキームへは送らない（認証情報の送り先の取り違え・SSRF）。allowAbsoluteUrls で許可', async () => {
    const { client } = fast({ headers: { authorization: 'Bearer secret' } });
    for (const p of ['http://evil.example/steal', '//evil.example/x', 'https://127.0.0.1:1/x', 'file:///etc/passwd', 'javascript:alert(1)', 'ftp://x/y']) await expect(client.get(p), p).rejects.toThrow();
    expect((await client.get('/../../x', { throwOnError: false })).status).toBe(404); // パスの .. は同じオリジンの中
    mock.on('GET', '/abs', { body: 'ok' });
    expect((await fast({ allowAbsoluteUrls: true }).client.get(`${mock.url}/abs`)).data).toBe('ok');
    await expect(createHttpClient().get('/rel')).rejects.toThrow(/baseUrl/);
  });
  it('別のオリジンへのリダイレクトでは Authorization が引き継がれない（fetch の仕様）', async () => {
    const other = await startMockServer();
    try {
      other.on('GET', '/dest', { body: 'arrived' });
      mock.on('GET', '/redir', { status: 302, headers: { location: `${other.url}/dest` } });
      const { client } = fast({ headers: { authorization: 'Bearer secret' } });
      expect((await client.get('/redir')).data).toBe('arrived');
      expect(other.requests[0]!.headers.authorization).toBeUndefined();
    } finally { await other.close(); }
  });
});

describe('レート制限（時計を差し替え）', () => {
  it('バースト分は待たずに通し、それ以降は 1/perSecond ずつ待つ。時間がたてば補充される。順番を守る', async () => {
    let t = 0;
    const waits: number[] = [];
    const limiter = createRateLimiter({ perSecond: 2, burst: 3, now: () => t, sleep: async (ms) => { waits.push(ms); t += ms; } });
    for (let i = 0; i < 3; i++) await limiter.acquire();
    expect(waits).toEqual([]);
    await limiter.acquire();
    await limiter.acquire();
    expect(waits).toEqual([500, 500]);
    t += 10_000;
    for (let i = 0; i < 3; i++) await limiter.acquire(); // 補充はバーストの上限まで
    expect(waits).toEqual([500, 500]);
    await limiter.acquire();
    expect(waits).toHaveLength(3);
    expect(() => createRateLimiter({ perSecond: 0 })).toThrow(RangeError);
  });
  it('同時に呼んでも、全体で守られる（実時間で 10 件 / 秒）', async () => {
    mock.on('GET', '/r', { body: 'ok' });
    const client = createHttpClient({ baseUrl: mock.url, rateLimiter: createRateLimiter({ perSecond: 20, burst: 1 }) });
    const t = Date.now();
    await Promise.all(Array.from({ length: 6 }, () => client.get('/r')));
    expect(Date.now() - t).toBeGreaterThanOrEqual(230); // 5 件分 × 50ms
    expect(mock.requests).toHaveLength(6);
  });
  it('待っている間の中断', async () => {
    const limiter = createRateLimiter({ perSecond: 0.1, burst: 1 });
    await limiter.acquire();
    const ctl = new AbortController();
    const p = limiter.acquire(ctl.signal);
    setTimeout(() => ctl.abort(new Error('stop')), 20);
    await expect(p).rejects.toThrow('stop');
  });
});

describe('サーキットブレーカー', () => {
  it('連続の失敗で開き、待ち時間のあいだは呼ばずに CircuitOpenError。半開きで 1 件だけ試し、成功で閉じる・失敗で開き直す', () => {
    let t = 0;
    const b = createCircuitBreaker({ failureThreshold: 3, resetMs: 1000, now: () => t });
    expect(b.state).toBe('closed');
    b.before(); b.failure(); b.before(); b.failure();
    b.before(); b.success(); // 成功で数え直し
    b.failure(); b.failure();
    expect(b.state).toBe('closed');
    b.failure();
    expect(b.state).toBe('open');
    t = 400;
    expect(() => b.before()).toThrow(CircuitOpenError);
    expect((() => { try { b.before(); } catch (e) { return (e as CircuitOpenError).retryAfterMs; } return undefined; })()).toBe(600);
    t = 1000;
    expect(b.state).toBe('half-open');
    b.before(); // 試験の 1 件
    expect(() => b.before()).toThrow(CircuitOpenError); // 試験中は他を通さない
    b.failure();
    expect(b.state).toBe('open'); // 失敗 → 開き直し
    t = 2000;
    b.before();
    b.success();
    expect(b.state).toBe('closed');
    b.before(); // 閉じたので通る
  });
  it('クライアントに組み込む: 5xx が続くと呼ばなくなり、4xx では開かない。時間がたって回復したら閉じる', async () => {
    let t = 0;
    const breaker = createCircuitBreaker({ failureThreshold: 2, resetMs: 5000, now: () => t });
    const { client } = fast({ circuitBreaker: breaker, retry: false });
    mock.on('GET', '/bad', { status: 500 });
    mock.on('GET', '/notfound', { status: 404 });
    await client.get('/bad').catch(() => {});
    await client.get('/notfound').catch(() => {}); // 4xx は成功として数える（連続が途切れる）
    await client.get('/bad').catch(() => {});
    expect(breaker.state).toBe('closed');
    await client.get('/bad').catch(() => {});
    expect(breaker.state).toBe('open');
    const before = mock.requests.length;
    await expect(client.get('/bad')).rejects.toBeInstanceOf(CircuitOpenError);
    expect(mock.requests.length).toBe(before); // サーバーには届いていない
    t = 6000;
    mock.on('GET', '/good', { body: 'ok' });
    expect((await client.get('/good')).data).toBe('ok');
    expect(breaker.state).toBe('closed');
  });
});

describe('ページング', () => {
  it('page: 空のページか、pageSize 未満で終わる。start・パラメータ名・追加のクエリ', async () => {
    mock.on('GET', '/items', (req) => {
      const p = Number(req.query.page);
      return { json: { items: p <= 3 ? Array.from({ length: p === 3 ? 1 : 2 }, (_, i) => `p${p}-${i}`) : [] } };
    });
    const { client } = fast();
    const all: string[] = [];
    for await (const x of paginate<string>(client, '/items', { strategy: { type: 'page', pageSize: 2 }, extract: (d) => d.items, query: { filter: 'a' } })) all.push(x);
    expect(all).toEqual(['p1-0', 'p1-1', 'p2-0', 'p2-1', 'p3-0']);
    expect(mock.requests.map((r) => r.query.page)).toEqual(['1', '2', '3']); // pageSize 未満の 3 ページ目で終わる
    expect(mock.requests[0]!.query).toMatchObject({ filter: 'a', per_page: '2' });
    mock.reset();
    mock.on('GET', '/items', (req) => ({ json: { items: Number(req.query.p) < 2 ? ['a', 'b'] : [] } }));
    const two: string[] = [];
    for await (const x of paginate<string>(client, '/items', { strategy: { type: 'page', param: 'p', start: 0 }, extract: (d) => d.items })) two.push(x);
    expect(two).toEqual(['a', 'b', 'a', 'b']);
  });
  it('offset と cursor と link', async () => {
    const data = Array.from({ length: 7 }, (_, i) => i);
    mock.on('GET', '/off', (req) => ({ json: data.slice(Number(req.query.offset), Number(req.query.offset) + Number(req.query.limit)) }));
    const { client } = fast();
    const a: number[] = [];
    for await (const x of paginate<number>(client, '/off', { strategy: { type: 'offset', limit: 3 } })) a.push(x);
    expect(a).toEqual(data);
    mock.on('GET', '/cur', (req) => { const c = Number(req.query.cursor ?? 0); return { json: { items: data.slice(c, c + 3), next: c + 3 < data.length ? String(c + 3) : null } }; });
    const b: number[] = [];
    for await (const x of paginate<number>(client, '/cur', { strategy: { type: 'cursor', nextCursor: (d) => d.next }, extract: (d) => d.items })) b.push(x);
    expect(b).toEqual(data);
    mock.on('GET', '/lnk', (req) => { const p = Number(req.query.page ?? 1); return { json: data.slice((p - 1) * 3, p * 3), headers: p < 3 ? { link: `<${mock.url}/lnk?page=${p + 1}>; rel="next"` } : ({} as Record<string, string>) }; });
    const c: number[] = [];
    for await (const x of paginate<number>(client, '/lnk', { strategy: { type: 'link' }, query: { page: 1 } })) c.push(x);
    expect(c).toEqual(data);
  });
  it('同じカーソル・同じ URL の繰り返し（無限ループ）と、ページ数の上限を検出して止まる。途中で break できる', async () => {
    mock.on('GET', '/loop', { json: { items: [1], next: 'same' } });
    const { client } = fast();
    const run = async () => { for await (const _ of paginate(client, '/loop', { strategy: { type: 'cursor', nextCursor: (d) => d.next }, extract: (d) => d.items })) void _; };
    await expect(run()).rejects.toThrow(/同じカーソル/);
    mock.on('GET', '/lloop', { json: [1], headers: { link: `<${mock.url}/lloop>; rel="next"` } });
    await expect((async () => { for await (const _ of paginate(client, '/lloop', { strategy: { type: 'link' } })) void _; })()).rejects.toThrow(/同じ URL/);
    mock.on('GET', '/endless', (req) => ({ json: { items: [1], next: `c${req.index}` } }));
    await expect((async () => { for await (const _ of paginate(client, '/endless', { strategy: { type: 'cursor', nextCursor: (d) => d.next }, extract: (d) => d.items, maxPages: 5 })) void _; })()).rejects.toThrow(/上限/);
    mock.on('GET', '/many', { json: { items: [1, 2, 3], next: 'x' } });
    const got: number[] = [];
    for await (const x of paginate<number>(client, '/many', { strategy: { type: 'cursor', nextCursor: () => 'y' }, extract: (d) => d.items })) { got.push(x); if (got.length === 2) break; }
    expect(got).toEqual([1, 2]);
    expect(mock.requests.filter((r) => r.path === '/many')).toHaveLength(1); // break したら次のページを取らない
  });
});

describe('GraphQL', () => {
  it('data を返す。errors があれば GraphQLError（部分的な data も持つ）。operationName・変数を送る', async () => {
    mock.on('POST', '/graphql', (req) => {
      const b = JSON.parse(req.body);
      return b.query.includes('fail') ? { json: { data: { partial: 1 }, errors: [{ message: 'boom', path: ['a', 0] }, { message: 'second' }] } } : { json: { data: { echo: b.variables, op: b.operationName } } };
    });
    const { client } = fast();
    expect(await graphql(client, '/graphql', 'query Q($x:Int){a}', { x: 1 }, { operationName: 'Q' })).toEqual({ echo: { x: 1 }, op: 'Q' });
    const err = (await graphql(client, '/graphql', 'query { fail }').catch((e) => e)) as GraphQLError;
    expect(err).toBeInstanceOf(GraphQLError);
    expect([err.message, err.data, err.errors[0].path]).toEqual(['boom; second', { partial: 1 }, ['a', 0]]);
    mock.on('POST', '/gql503', [{ status: 503 }, { json: { data: { ok: 1 } } }]);
    expect(await graphql(client, '/gql503', 'query { ok }')).toEqual({ ok: 1 }); // クエリは読み取りなので、POST でも再試行する
    mock.on('POST', '/gqlm', [{ status: 503 }, { json: { data: { ok: 1 } } }]);
    await expect(graphql(client, '/gqlm', 'mutation { create }')).rejects.toMatchObject({ status: 503, attempts: 1 }); // mutation は再試行しない（二重実行を避ける）
  });
});
