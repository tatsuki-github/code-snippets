/**
 * honoRpcClient のテスト。hc の fetch にサーバー（rpcServer.ts）の app.request を渡し、ネットワークに出ずに
 * 型付きの呼び出し・認証ヘッダー・ApiError への変換・タイムアウトと中断を確かめる。
 */
import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { ApiError, createApiClient, unwrap, type FetchLike } from './honoRpcClient';
import { createRpcApp, type Todo } from './rpcServer';

function setup(extra: { getToken?: () => string | undefined; timeoutMs?: number; fetch?: FetchLike } = {}) {
  const app = createRpcApp();
  const seen: Request[] = [];
  const fetchFn: FetchLike =
    extra.fetch ??
    (async (input, init) => {
      const req = new Request(input, init);
      seen.push(req.clone());
      return app.request(req);
    });
  const client = createApiClient({ baseUrl: 'http://api.test', getToken: extra.getToken, timeoutMs: extra.timeoutMs, fetch: fetchFn });
  return { client, seen };
}

describe('honoRpcClient', () => {
  it('作成・取得・一覧・更新・削除を型付きで呼べる', async () => {
    const { client } = setup();
    const todo = await unwrap(client.api.todos.$post({ json: { title: '  請求書を送る ', due: '2026-12-01' } }));
    expectTypeOf(todo).toEqualTypeOf<Todo>();
    expect(todo).toMatchObject({ title: '請求書を送る', done: false, due: '2026-12-01' });

    const got = await unwrap(client.api.todos[':id'].$get({ param: { id: todo.id } }));
    expect(got.id).toBe(todo.id);

    const updated = await unwrap(client.api.todos[':id'].$patch({ param: { id: todo.id }, json: { done: true } }));
    expect(updated.done).toBe(true);

    const list = await unwrap(client.api.todos.$get({ query: { done: 'true' } }));
    expectTypeOf(list.items).toEqualTypeOf<Todo[]>();
    expect(list.items.map((t) => t.id)).toEqual([todo.id]);

    const deleted = await unwrap(client.api.todos[':id'].$delete({ param: { id: todo.id } }));
    expect(deleted).toBeUndefined();
  });

  it('res.status で絞り込むと本文の型が決まる', async () => {
    const { client } = setup();
    const res = await client.api.todos[':id'].$get({ param: { id: crypto.randomUUID() } });
    expect(res.status).toBe(404);
    if (res.status === 404) {
      const body = await res.json();
      expectTypeOf(body.error.code).toEqualTypeOf<string>();
      expect(body.error.code).toBe('not_found');
    }
  });

  it('4xx は ApiError（code・issues つき）', async () => {
    const { client } = setup();
    await unwrap(client.api.todos.$post({ json: { title: 'a' } }));
    const dup = await unwrap(client.api.todos.$post({ json: { title: 'a' } })).catch((e: unknown) => e);
    expect(dup).toBeInstanceOf(ApiError);
    expect(dup).toMatchObject({ status: 409, code: 'duplicate', retryable: false });

    const invalid = (await unwrap(client.api.todos.$post({ json: { title: '', due: '2026-13-40' } })).catch((e: unknown) => e)) as ApiError;
    expect(invalid.status).toBe(400);
    expect(invalid.issues.map((i) => i.path).sort()).toEqual(['json.due', 'json.title']);

    const notFound = (await unwrap(client.api.todos[':id'].$get({ param: { id: 'not-uuid' } })).catch((e: unknown) => e)) as ApiError;
    expect(notFound.status).toBe(400);
  });

  it('getToken を毎回呼んで Authorization を付ける', async () => {
    let n = 0;
    const { client, seen } = setup({ getToken: () => `token-${++n}` });
    await unwrap(client.api.todos.$get({ query: {} }));
    await unwrap(client.api.todos.$get({ query: {} }));
    expect(seen.map((r) => r.headers.get('authorization'))).toEqual(['Bearer token-1', 'Bearer token-2']);
    const anon = setup({ getToken: () => undefined });
    await unwrap(anon.client.api.todos.$get({ query: {} }));
    expect(anon.seen[0]?.headers.get('authorization')).toBeNull();
  });

  it('URL を組み立てられる（$url）', () => {
    const { client } = setup();
    expect(client.api.todos[':id'].$url({ param: { id: 'abc' } }).href).toBe('http://api.test/api/todos/abc');
  });

  it('タイムアウトと中断は status 0 の ApiError', async () => {
    // 応答しないサーバー（本物の fetch と同じく、中断済みの signal ならすぐ失敗する）
    const hang: FetchLike = (_input, init) =>
      new Promise((_resolve, reject) => {
        if (init?.signal?.aborted) return reject(init.signal.reason);
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
      });
    const slow = setup({ fetch: hang, timeoutMs: 20 });
    const timeout = (await unwrap(slow.client.api.todos.$get({ query: {} })).catch((e: unknown) => e)) as ApiError;
    expect(timeout).toMatchObject({ status: 0, code: 'timeout', retryable: true });

    const controller = new AbortController();
    const pending = unwrap(slow.client.api.todos.$get({ query: {} }, { init: { signal: controller.signal } }));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
  });

  it('接続できない・JSON でない 5xx も ApiError にそろえる', async () => {
    const down = setup({ fetch: async () => Promise.reject(new TypeError('fetch failed')) });
    await expect(unwrap(down.client.api.todos.$get({ query: {} }))).rejects.toMatchObject({ status: 0, code: 'network_error' });
    const html = setup({ fetch: async () => new Response('<h1>Bad Gateway</h1>', { status: 502, statusText: 'Bad Gateway' }) });
    await expect(unwrap(html.client.api.todos.$get({ query: {} }))).rejects.toMatchObject({ status: 502, code: 'http_502', message: 'Bad Gateway', retryable: true });
  });

  it('サーバーの想定外の例外は 500 の JSON', async () => {
    const store = new Map<string, Todo>();
    const app = createRpcApp(store);
    vi.spyOn(store, 'values').mockImplementation(() => {
      throw new Error('壊れた');
    });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const client = createApiClient({ baseUrl: 'http://api.test', fetch: (input, init) => app.request(new Request(input, init)) });
    await expect(unwrap(client.api.todos.$get({ query: {} }))).rejects.toMatchObject({ status: 500, code: 'internal' });
    errSpy.mockRestore();
  });
});
