/**
 * expressApi のテスト。実際に Express を一時ポートで起動し、fetch でリクエストする（supertest などの追加の依存なし）。
 */
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { HttpError, PROBLEM_JSON, asyncHandler, createApp, errorHandler, gracefulShutdown, valid, validate, z } from './expressApi';

const Body = z.strictObject({ name: z.string().min(1), age: z.number().int().min(0).optional() });
const Query = z.object({ page: z.coerce.number().int().min(1).default(1) });
let server: Server, base: string;
const errors: unknown[] = [];

beforeAll(async () => {
  const app = createApp({
    corsOrigins: ['https://app.example.com'],
    bodyLimit: '1kb',
    routes: (r) => {
      r.post('/items', validate('body', Body), (_req, res) => void res.status(201).json(valid(res, 'body')));
      r.get('/items', validate('query', Query), (_req, res) => void res.json(valid(res, 'query')));
      r.get('/async-fail', asyncHandler(async () => { throw new HttpError(409, 'conflict', '重複しています'); }));
      r.get('/async-crash', asyncHandler(async () => { throw new Error('秘密の内部情報 password=hunter2'); }));
      r.get('/sync-crash', () => { throw new Error('sync boom'); });
    },
  });
  // テストではエラーログを溜める（createApp 内の既定のログを差し替えて確認するため、末尾のハンドラーをもう 1 つ足さずに stderr を監視する）
  vi.spyOn(console, 'error').mockImplementation((m) => { errors.push(m); });
  await new Promise<void>((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

describe('expressApi', () => {
  it('/healthz とセキュリティヘッダー、X-Powered-By なし', async () => {
    const r = await fetch(`${base}/healthz`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ status: 'ok' });
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('x-frame-options')).toBe('DENY');
    expect(r.headers.get('strict-transport-security')).toContain('max-age');
    expect(r.headers.get('x-powered-by')).toBeNull();
  });
  it('リクエスト ID: 正しい形式は引き継ぎ、不正（改行・長すぎ）は作り直す', async () => {
    const ok = await fetch(`${base}/healthz`, { headers: { 'x-request-id': 'abc-123_X' } });
    expect(ok.headers.get('x-request-id')).toBe('abc-123_X');
    const bad = await fetch(`${base}/healthz`, { headers: { 'x-request-id': 'x'.repeat(100) } });
    expect(bad.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect((await fetch(`${base}/healthz`)).headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('zod の検証: 正常は 201、未知の項目・型違い・空は 400 で場所つき', async () => {
    const post = (b: unknown) => fetch(`${base}/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
    expect((await post({ name: 'a', age: 3 })).status).toBe(201);
    for (const bad of [{ name: 'a', extra: 1 }, { name: '' }, { name: 'a', age: 'x' }, {}]) {
      const r = await post(bad);
      expect(r.status).toBe(400);
      expect(r.headers.get('content-type')).toBe(PROBLEM_JSON);
      const j = await r.json();
      expect(j).toMatchObject({ status: 400, title: 'validation_failed' });
      expect(j.errors.length).toBeGreaterThan(0);
    }
    const j = await (await post({ name: '', age: -1 })).json();
    expect(j.errors.map((e: { path: string }) => e.path).sort()).toEqual(['age', 'name']);
  });
  it('クエリの検証と型変換・既定値', async () => {
    expect(await (await fetch(`${base}/items`)).json()).toEqual({ page: 1 });
    expect(await (await fetch(`${base}/items?page=3`)).json()).toEqual({ page: 3 });
    expect((await fetch(`${base}/items?page=0`)).status).toBe(400);
  });
  it('壊れた JSON は 400、大きすぎる本文は 413', async () => {
    const bad = await fetch(`${base}/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{oops' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).title).toBe('invalid_json');
    const big = await fetch(`${base}/items`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'a'.repeat(5000) }) });
    expect(big.status).toBe(413);
  });
  it('async ハンドラーの HttpError は指定の状態で、想定外の例外は 500 の定型文（内部情報を出さない）', async () => {
    const c = await fetch(`${base}/async-fail`);
    expect(c.status).toBe(409);
    expect(await c.json()).toMatchObject({ title: 'conflict', detail: '重複しています' });
    for (const path of ['/async-crash', '/sync-crash']) {
      const r = await fetch(`${base}${path}`);
      expect(r.status).toBe(500);
      const text = await r.text();
      expect(text).not.toContain('hunter2');
      expect(text).not.toContain('boom');
      expect(JSON.parse(text)).toMatchObject({ title: 'internal', requestId: expect.any(String) });
    }
    expect(errors.some((e) => String(e).includes('hunter2'))).toBe(true); // 詳細はログにだけ残る
  });
  it('404 も problem+json で、リクエスト ID つき', async () => {
    const r = await fetch(`${base}/nope`);
    expect(r.status).toBe(404);
    expect(r.headers.get('content-type')).toBe(PROBLEM_JSON);
    expect((await r.json()).requestId).toBe(r.headers.get('x-request-id'));
  });
  it('CORS: 許可リストの完全一致だけ。preflight は 204。許可外には何も付けない', async () => {
    const ok = await fetch(`${base}/healthz`, { headers: { origin: 'https://app.example.com' } });
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect(ok.headers.get('vary')).toContain('Origin');
    const no = await fetch(`${base}/healthz`, { headers: { origin: 'https://evil.example.com' } });
    expect(no.headers.get('access-control-allow-origin')).toBeNull();
    const pre = await fetch(`${base}/items`, { method: 'OPTIONS', headers: { origin: 'https://app.example.com', 'access-control-request-method': 'POST' } });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-methods')).toContain('POST');
  });
  it('グレースフルシャットダウン: 処理中のリクエストを待ってから閉じ、2 回呼んでも同じ', async () => {
    const app = createApp({ routes: (r) => r.get('/slow', asyncHandler(async (_q, res) => { await new Promise((x) => setTimeout(x, 150)); res.json({ done: true }); })) });
    const s = await new Promise<Server>((resolve) => { const x = app.listen(0, () => resolve(x)); });
    const url = `http://127.0.0.1:${(s.address() as AddressInfo).port}/slow`;
    const pending = fetch(url).then((r) => r.json());
    await new Promise((x) => setTimeout(x, 30));
    const onClose = vi.fn(async () => {});
    const shutdown = gracefulShutdown(s, { timeoutMs: 2000, onClose });
    const closed = shutdown();
    expect(shutdown()).toBe(closed); // 2 回目は同じ Promise
    expect(await pending).toEqual({ done: true }); // 処理中のものは完了する
    await closed;
    expect(onClose).toHaveBeenCalledTimes(1);
    await expect(fetch(url)).rejects.toThrow(); // 新しい接続は受けない
  });
  it('errorHandler: ヘッダー送信済みなら next(err) に渡す', () => {
    const next = vi.fn();
    errorHandler(() => {})(new Error('x'), {} as never, { headersSent: true } as never, next);
    expect(next).toHaveBeenCalled();
  });
});
