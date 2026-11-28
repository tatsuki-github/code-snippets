/**
 * Hono RPC のサーバー側（honoRpcClient.ts の型の元）。ルートをメソッドチェーンで定義し、その型を AppType として export する。
 *
 * - チェーンで書くのが要点: `const app = new Hono(); app.get(...)` と別々の文にすると、ルートの型が app の型に残らず、
 *   クライアント（hc<AppType>）が何も補完できない。
 * - 入力は hono/validator + zod で検証する。検証後の型が、そのままクライアントの引数の型になる。
 * - 応答は c.json(本文, 状態コード) と状態コードを明示する。クライアントは res.status で絞り込むと本文の型が決まる。
 * - エラーの本文は { error: { code, message } } にそろえる（クライアントの ApiError に変換する）。
 *
 * ストアはメモリ上の Map（例示用）。D1 を使う場合は d1Repository.ts と同じ形で置き換える。
 */
import { Hono } from 'hono';
import type { MiddlewareHandler, TypedResponse, ValidationTargets } from 'hono';
import { validator } from 'hono/validator';
import { z } from 'zod';

export type Todo = { id: string; title: string; done: boolean; due: string | null; createdAt: string };
export type ApiErrorBody = { error: { code: string; message: string; issues?: { path: string; message: string }[] } };

const TodoCreate = z.strictObject({ title: z.string().trim().min(1).max(200), due: z.iso.date().nullish() });
const TodoPatch = z
  .strictObject({ title: z.string().trim().min(1).max(200).optional(), done: z.boolean().optional(), due: z.iso.date().nullable().optional() })
  .refine((v) => Object.keys(v).length > 0, { message: '更新する項目を 1 つ以上指定する' });
const ListQuery = z.object({ done: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) });
const IdParam = z.object({ id: z.uuid() });

const errorBody = (code: string, message: string, issues?: { path: string; message: string }[]): ApiErrorBody => ({
  error: { code, message, ...(issues ? { issues } : {}) },
});

/**
 * hono/validator + zod。戻り値の型を明示して、クライアントの引数の型を z.input（既定値つきの項目は省略可）にする
 * （validator をそのまま使うと検証後の型 z.output が入力の型にもなり、default() の項目までクライアントで必須になる）。
 * 失敗時の 400 の本文の型も応答の型に含める。
 */
function zv<Target extends keyof ValidationTargets, Schema extends z.ZodType>(
  target: Target,
  schema: Schema,
): MiddlewareHandler<any, string, { in: { [K in Target]: z.input<Schema> }; out: { [K in Target]: z.output<Schema> } }, TypedResponse<ApiErrorBody, 400, 'json'>> {
  return validator(target, async (value, c) => {
    const r = await schema.safeParseAsync(value);
    if (!r.success) {
      const issues = r.error.issues.map((i) => ({ path: [target, ...i.path.map(String)].join('.'), message: i.message }));
      return c.json(errorBody('invalid_request', '入力内容に誤りがある', issues), 400);
    }
    return r.data as z.output<Schema>;
  }) as never;
}

export function createRpcApp(store: Map<string, Todo> = new Map()) {
  const app = new Hono()
    .basePath('/api')
    .get('/todos', zv('query', ListQuery), (c) => {
      const { done, limit } = c.req.valid('query');
      const items = [...store.values()].filter((t) => done === undefined || t.done === (done === 'true')).slice(0, limit);
      return c.json({ items }, 200);
    })
    .post('/todos', zv('json', TodoCreate), (c) => {
      const input = c.req.valid('json');
      if ([...store.values()].some((t) => t.title === input.title)) return c.json(errorBody('duplicate', '同じタイトルの todo がある'), 409);
      const todo: Todo = { id: crypto.randomUUID(), title: input.title, done: false, due: input.due ?? null, createdAt: new Date().toISOString() };
      store.set(todo.id, todo);
      return c.json(todo, 201);
    })
    .get('/todos/:id', zv('param', IdParam), (c) => {
      const todo = store.get(c.req.valid('param').id);
      if (!todo) return c.json(errorBody('not_found', 'todo が見つからない'), 404);
      return c.json(todo, 200);
    })
    .patch('/todos/:id', zv('param', IdParam), zv('json', TodoPatch), (c) => {
      const { id } = c.req.valid('param');
      const todo = store.get(id);
      if (!todo) return c.json(errorBody('not_found', 'todo が見つからない'), 404);
      const patch = c.req.valid('json');
      const updated: Todo = {
        ...todo,
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.done !== undefined ? { done: patch.done } : {}),
        ...(patch.due !== undefined ? { due: patch.due } : {}),
      };
      store.set(id, updated);
      return c.json(updated, 200);
    })
    .delete('/todos/:id', zv('param', IdParam), (c) => {
      if (!store.delete(c.req.valid('param').id)) return c.json(errorBody('not_found', 'todo が見つからない'), 404);
      return c.body(null, 204);
    });
  // onError / notFound はチェーンの外で足す（ルートの型には影響しない）
  app.notFound((c) => c.json(errorBody('not_found', 'パスが見つからない'), 404));
  app.onError((err, c) => {
    console.error('想定外の例外', err);
    return c.json(errorBody('internal', 'サーバー内部でエラーが発生した'), 500);
  });
  return app;
}

/** クライアントが import するのはこの型だけ（実装は import しないので、サーバーのコードはクライアントの束に入らない）。 */
export type AppType = ReturnType<typeof createRpcApp>;
