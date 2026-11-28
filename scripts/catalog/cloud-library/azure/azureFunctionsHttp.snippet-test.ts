import { HttpRequest, InvocationContext } from '@azure/functions';
import { describe, expect, it } from 'vitest';
import { createHttpHandlers, type Todo, type TodoStore } from './azureFunctionsHttp';

function memoryStore(o: { pingFails?: boolean; createFails?: boolean } = {}): TodoStore & { todos: Map<string, Todo> } {
  const todos = new Map<string, Todo>();
  let seq = 0;
  return {
    todos,
    get: async (id) => todos.get(id),
    create: async (input) => {
      if (o.createFails) throw new Error('DB 接続エラー: secret-host:1234');
      const t: Todo = { id: `t${++seq}`, title: input.title, dueDate: input.dueDate, done: false, createdAt: '2026-11-28T00:00:00Z' };
      todos.set(t.id, t);
      return t;
    },
    ping: async () => { if (o.pingFails) throw new Error('down'); },
  };
}
const ctx = () => new InvocationContext({ invocationId: 'inv-1', functionName: 'test', logHandler: () => {} });
const post = (body: string, headers: Record<string, string> = { 'content-type': 'application/json' }) =>
  new HttpRequest({ method: 'POST', url: 'http://localhost:7071/api/todos', body: { string: body }, headers });

describe('createTodo', () => {
  it('201 と Location を返す', async () => {
    const store = memoryStore();
    const res = await createHttpHandlers(store).createTodo(post(JSON.stringify({ title: '  牛乳を買う ', dueDate: '2026-12-01' })), ctx());
    expect(res.status).toBe(201);
    expect(res.headers).toEqual({ location: '/api/todos/t1' });
    expect(res.jsonBody).toMatchObject({ id: 't1', title: '牛乳を買う', dueDate: '2026-12-01' });
  });

  it('検証エラーは 422 の problem+json（項目ごと）', async () => {
    const res = await createHttpHandlers(memoryStore()).createTodo(post(JSON.stringify({ title: '', dueDate: '12/01', extra: 1 })), ctx());
    expect(res.status).toBe(422);
    expect((res.headers as Record<string, string>)['content-type']).toMatch(/^application\/problem\+json/);
    expect(res.jsonBody).toMatchObject({ type: 'about:blank', status: 422, instance: 'inv-1' });
    expect((res.jsonBody as { errors: { field: string }[] }).errors.map((e) => e.field).sort()).toEqual(['dueDate', 'extra', 'title']);
  });

  it('Content-Type 違いは 415、JSON 構文エラーは 400、大きすぎる本文は 413', async () => {
    const h = createHttpHandlers(memoryStore());
    expect((await h.createTodo(post('{"title":"a"}', { 'content-type': 'text/plain' }), ctx())).status).toBe(415);
    expect((await h.createTodo(post('{"title":'), ctx())).status).toBe(400);
    expect((await h.createTodo(post(JSON.stringify({ title: 'x'.repeat(70_000) })), ctx())).status).toBe(413);
    expect((await h.createTodo(post('[1]'), ctx())).status).toBe(422);
  });

  it('想定外の例外は 500 で、内部のメッセージを返さない', async () => {
    const logs: unknown[][] = [];
    const c = new InvocationContext({ invocationId: 'inv-9', logHandler: (_l, ...a) => logs.push(a) });
    const res = await createHttpHandlers(memoryStore({ createFails: true })).createTodo(post('{"title":"a"}'), c);
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.jsonBody)).not.toContain('secret-host');
    expect(res.jsonBody).toMatchObject({ instance: 'inv-9' });
    expect(logs.length).toBeGreaterThan(0);
  });
});

describe('getTodo と health', () => {
  it('ルートパラメーターで取得、なければ 404、形式違いは 400', async () => {
    const store = memoryStore();
    const h = createHttpHandlers(store);
    await store.create({ title: 'a' });
    const get = (id: string) => new HttpRequest({ method: 'GET', url: `http://localhost/api/todos/${id}`, params: { id } });
    expect((await h.getTodo(get('t1'), ctx())).jsonBody).toMatchObject({ id: 't1' });
    expect((await h.getTodo(get('t404'), ctx())).status).toBe(404);
    expect((await h.getTodo(get('../etc'), ctx())).status).toBe(400);
  });

  it('health: 依存先が落ちていれば 503', async () => {
    const req = new HttpRequest({ method: 'GET', url: 'http://localhost/api/healthz' });
    expect((await createHttpHandlers(memoryStore()).health(req, ctx())).status).toBe(200);
    expect((await createHttpHandlers(memoryStore({ pingFails: true })).health(req, ctx())).status).toBe(503);
  });
});
