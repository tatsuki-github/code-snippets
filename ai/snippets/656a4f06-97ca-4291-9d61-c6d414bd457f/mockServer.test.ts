import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startMockServer, type MockServer } from './mockServer';

let mock: MockServer;
beforeEach(async () => { mock = await startMockServer(); });
afterEach(async () => { await mock.close(); });

describe('mockServer', () => {
  it('順番に返し、最後を繰り返す。届いたリクエストを記録する（メソッド・パス・クエリ・ヘッダー・本文）', async () => {
    mock.on('GET', '/seq', [{ status: 503 }, { json: { n: 2 } }]);
    expect((await fetch(`${mock.url}/seq`)).status).toBe(503);
    const r2 = await fetch(`${mock.url}/seq?a=1&a=2&b=x`, { headers: { 'x-test': 'v' } });
    expect([r2.status, await r2.json()]).toEqual([200, { n: 2 }]);
    expect((await fetch(`${mock.url}/seq`)).status).toBe(200); // 最後を繰り返す
    expect(mock.requests[1]).toMatchObject({ method: 'GET', path: '/seq', query: { a: ['1', '2'], b: 'x' }, index: 1 });
    expect(mock.requests[1]!.headers['x-test']).toBe('v');
    await fetch(`${mock.url}/post`, { method: 'POST', body: 'hello' });
    expect(mock.requests.at(-1)).toMatchObject({ method: 'POST', body: 'hello' });
  });
  it('関数・正規表現・メソッドの指定・ヘッダー・遅延・存在しない経路は 404', async () => {
    mock.on('*', /^\/echo\/\d+$/, (req, n) => ({ json: { m: req.method, n }, headers: { 'x-n': String(n), 'set-cookie': ['a=1', 'b=2'] } }));
    mock.on('PUT', '/only-put', { body: 'ok' });
    const a = await fetch(`${mock.url}/echo/5`, { method: 'DELETE' });
    expect([await a.json(), a.headers.get('x-n')]).toEqual([{ m: 'DELETE', n: 0 }, '0']);
    expect(a.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
    expect((await fetch(`${mock.url}/echo/x`)).status).toBe(404);
    expect((await fetch(`${mock.url}/only-put`)).status).toBe(404);
    expect(await (await fetch(`${mock.url}/only-put`, { method: 'PUT' })).text()).toBe('ok');
    mock.on('GET', '/delay', { delayMs: 150, body: 'late' });
    const t = Date.now();
    await fetch(`${mock.url}/delay`);
    expect(Date.now() - t).toBeGreaterThanOrEqual(140);
  });
  it('接続を切る（drop）・本文を少しずつ流す・巨大な本文は 413・reset', async () => {
    mock.on('GET', '/drop', { drop: true });
    await expect(fetch(`${mock.url}/drop`)).rejects.toThrow();
    mock.on('GET', '/trickle', { body: 'abcdef', trickleMs: 30 });
    const t = Date.now();
    expect(await (await fetch(`${mock.url}/trickle`)).text()).toBe('abcdef');
    expect(Date.now() - t).toBeGreaterThanOrEqual(150);
    mock.on('POST', '/big', { body: 'x' });
    expect((await fetch(`${mock.url}/big`, { method: 'POST', body: 'x'.repeat(6 * 1024 * 1024) })).status).toBe(413);
    mock.reset();
    expect(mock.requests).toEqual([]);
    expect((await fetch(`${mock.url}/trickle`)).status).toBe(404);
  });
  it('127.0.0.1 だけで待ち受け、close のあとは接続できない（つながったままの接続があっても閉じる）', async () => {
    expect(mock.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    mock.on('GET', '/hang', { delayMs: 60_000, body: 'x' });
    const pending = fetch(`${mock.url}/hang`).catch((e) => e);
    await new Promise((r) => setTimeout(r, 50));
    const t = Date.now();
    await mock.close();
    expect(Date.now() - t).toBeLessThan(2000);
    expect(await pending).toBeInstanceOf(Error);
    await expect(fetch(`${mock.url}/x`)).rejects.toThrow();
    mock = await startMockServer(); // afterEach で閉じる
  });
});
