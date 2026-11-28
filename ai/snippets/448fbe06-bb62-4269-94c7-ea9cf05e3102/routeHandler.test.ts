import { describe, expect, it, vi } from 'vitest';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { HttpError, createCorsPreflight, defineRoute, json, readJson, readParams, readQuery } from './routeHandler';

const ctx = (params: Record<string, string | string[]> = {}) => ({ params: Promise.resolve(params) });
const post = (body: BodyInit | null, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
  new Request('https://api.example.com/api/items', { method: 'POST', body, headers });
const Item = z.object({ name: z.string().min(1), qty: z.number().int().positive() });

/** readJson を使うハンドラーを包んで、応答を返す。 */
const run = async (req: Request, maxBytes?: number) =>
  defineRoute(async (r) => json(await readJson(r, Item, { maxBytes })), { onError: () => {} })(req, ctx());

describe('readJson', () => {
  it('正しい本文は検証後の値を返す', async () => {
    const res = await run(post(JSON.stringify({ name: 'a', qty: 2 })));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ name: 'a', qty: 2 });
  });
  it('Content-Type が JSON でなければ 415', async () => {
    const res = await run(post('{}', { 'content-type': 'text/plain' }));
    expect(res.status).toBe(415);
    expect(res.headers.get('content-type')).toMatch(/^application\/problem\+json/);
  });
  it('application/merge-patch+json のような +json も受け付ける', async () => {
    const res = await run(post(JSON.stringify({ name: 'a', qty: 1 }), { 'content-type': 'application/merge-patch+json; charset=utf-8' }));
    expect(res.status).toBe(200);
  });
  it('JSON の構文エラーは 400', async () => {
    const res = await run(post('{"name":'));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ type: 'about:blank', title: 'Bad Request', status: 400 });
  });
  it('検証エラーは 422 で項目ごとの errors を返す', async () => {
    const res = await run(post(JSON.stringify({ name: '', qty: 0 })));
    expect(res.status).toBe(422);
    const body = (await res.json()) as { errors: { path: string }[] };
    expect(body.errors.map((e) => e.path).sort()).toEqual(['name', 'qty']);
  });
  it('Content-Length が上限を超えれば読まずに 413', async () => {
    const req = post(JSON.stringify({ name: 'a', qty: 1 }), { 'content-type': 'application/json', 'content-length': '999999' });
    expect((await run(req, 100)).status).toBe(413);
  });
  it('Content-Length がなくても、読み取った量が上限を超えた時点で 413', async () => {
    const big = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < 10; i++) c.enqueue(new TextEncoder().encode('x'.repeat(50)));
        c.close();
      },
    });
    const req = new Request('https://api.example.com/x', { method: 'POST', body: big, headers: { 'content-type': 'application/json' }, duplex: 'half' } as RequestInit);
    expect((await run(req, 100)).status).toBe(413);
  });
  it('上限ちょうどは通す', async () => {
    const body = JSON.stringify({ name: 'a', qty: 1 });
    expect((await run(post(body), new TextEncoder().encode(body).byteLength)).status).toBe(200);
  });
});

describe('readParams / readQuery', () => {
  it('Promise の params を検証し、不正なら 404', async () => {
    const h = defineRoute(async (_r, c) => json(await readParams(c, z.object({ id: z.uuid() }))));
    const ok = await h(new Request('https://x/api/items/1'), ctx({ id: '0b6c4c0e-6f7c-4c56-9a49-8f1d0a5c6b1e' }));
    expect(ok.status).toBe(200);
    expect((await h(new Request('https://x/api/items/1'), ctx({ id: 'abc' }))).status).toBe(404);
  });
  it('クエリの同名キーは配列、不正なら 400', async () => {
    const Q = z.object({ tag: z.array(z.string()), page: z.coerce.number().int().min(1).default(1) });
    expect(readQuery(new Request('https://x/?tag=a&tag=b&page=2'), Q)).toEqual({ tag: ['a', 'b'], page: 2 });
    const h = defineRoute(async (r) => json(readQuery(r, Q)));
    expect((await h(new Request('https://x/?tag=a&tag=b&page=0'), ctx())).status).toBe(400);
  });
});

describe('defineRoute', () => {
  it('HttpError は status・detail・拡張メンバー・ヘッダーを problem+json で返す', async () => {
    const h = defineRoute(() => { throw new HttpError(401, 'Unauthorized', 'ログインが必要です', { code: 'login' }, { 'www-authenticate': 'Bearer' }); });
    const res = await h(new Request('https://x/'), ctx());
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toBe('Bearer');
    expect(await res.json()).toEqual({ type: 'about:blank', title: 'Unauthorized', status: 401, detail: 'ログインが必要です', code: 'login' });
  });
  it('想定外の例外は 500 で中身を隠し、onError に渡す', async () => {
    const onError = vi.fn();
    const h = defineRoute(() => { throw new Error('secret connection string'); }, { onError });
    const res = await h(new Request('https://x/'), ctx());
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('secret');
    expect(onError).toHaveBeenCalledOnce();
  });
});

describe('Next.js の制御用の例外', () => {
  it('ハンドラーの中の redirect() は 500 にせず投げ直す', async () => {
    const onError = vi.fn();
    const h = defineRoute(() => redirect('/login'), { onError });
    await expect(h(new Request('https://x/'), ctx())).rejects.toMatchObject({ digest: expect.stringMatching(/^NEXT_REDIRECT/) });
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('CORS', () => {
  const cors = { origins: ['https://app.example.com'], credentials: true, methods: ['GET', 'POST'], headers: ['content-type'] };
  it('許可したオリジンにだけ Allow-Origin と Allow-Credentials を返し、Vary: Origin を付ける', async () => {
    const h = defineRoute(() => json({ ok: true }), { cors });
    const ok = await h(new Request('https://x/', { headers: { origin: 'https://app.example.com' } }), ctx());
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true');
    expect(ok.headers.get('vary')).toContain('Origin');
    const ng = await h(new Request('https://x/', { headers: { origin: 'https://evil.example' } }), ctx());
    expect(ng.headers.get('access-control-allow-origin')).toBeNull();
  });
  it('エラー応答にも CORS のヘッダーを付ける（ブラウザがエラーの中身を読める）', async () => {
    const h = defineRoute(() => { throw new HttpError(400, 'Bad Request'); }, { cors });
    const res = await h(new Request('https://x/', { headers: { origin: 'https://app.example.com' } }), ctx());
    expect(res.status).toBe(400);
    expect(res.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
  });
  it('プリフライトは許可したオリジンにだけメソッドとヘッダーを返す', () => {
    const pre = createCorsPreflight(cors);
    const ok = pre(new Request('https://x/', { method: 'OPTIONS', headers: { origin: 'https://app.example.com', 'access-control-request-method': 'POST' } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get('access-control-allow-methods')).toBe('GET, POST');
    expect(ok.headers.get('access-control-max-age')).toBe('600');
    const ng = pre(new Request('https://x/', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }));
    expect(ng.headers.get('access-control-allow-origin')).toBeNull();
  });
  it("credentials と '*' の組み合わせは設定の誤りとして拒む", () => {
    const pre = createCorsPreflight({ origins: ['*'], credentials: true });
    expect(() => pre(new Request('https://x/', { method: 'OPTIONS', headers: { origin: 'https://a.example' } }))).toThrow(/'\*'/);
  });
});
