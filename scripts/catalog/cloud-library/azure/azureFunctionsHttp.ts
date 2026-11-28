/**
 * Azure Functions（Node.js・v4 プログラミングモデル、@azure/functions 4.x）の HTTP 関数。
 * - JSON 本文の検証（Content-Type・サイズ上限・構文・項目ごとのエラー）、エラーは RFC 9457 の application/problem+json。
 * - ルートパラメーター（todos/{id}）、authLevel（anonymous / function）、依存先を確認するヘルスチェック。
 * - ハンドラーは export し、登録は registerHttpFunctions() に分ける（テストでは HttpRequest と InvocationContext を作って直接呼ぶ）。
 * ルートの前には host.json の extensions.http.routePrefix（既定 'api'）が付く: /api/todos/{id}。
 */
import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';

export interface Todo { id: string; title: string; dueDate?: string; done: boolean; createdAt: string }
export interface CreateTodoInput { title: string; dueDate?: string }

/** 保存先（Cosmos のリポジトリなど）。テストでは偽物を渡す。 */
export interface TodoStore {
  get(id: string): Promise<Todo | undefined>;
  create(input: CreateTodoInput): Promise<Todo>;
  /** ヘルスチェック用（軽い読み取り）。 */
  ping(): Promise<void>;
}

export interface FieldError { field: string; message: string }

/** problem+json の応答を作る（ステータスと人が読む説明。内部の例外メッセージやスタックは入れない）。 */
export function problem(status: number, title: string, extra: { detail?: string; errors?: FieldError[]; instance?: string } = {}): HttpResponseInit {
  return {
    status,
    headers: { 'content-type': 'application/problem+json; charset=utf-8', 'cache-control': 'no-store' },
    jsonBody: { type: 'about:blank', title, status, ...extra },
  };
}

/** 検証エラーなどを投げると problem+json に変換される。 */
export class HttpProblem extends Error {
  constructor(readonly status: number, readonly title: string, readonly extra: { detail?: string; errors?: FieldError[] } = {}) { super(title); this.name = 'HttpProblem'; }
}

/** JSON 本文を読む。Content-Type が JSON でない → 415、大きすぎる → 413、構文エラー → 400。 */
export async function readJsonBody(request: HttpRequest, maxBytes = 64 * 1024): Promise<unknown> {
  const type = request.headers.get('content-type') ?? '';
  if (!/^application\/(.+\+)?json\b/i.test(type)) throw new HttpProblem(415, 'Content-Type は application/json にしてください');
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new HttpProblem(413, `本文が大きすぎます（上限 ${maxBytes} バイト）`);
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new HttpProblem(413, `本文が大きすぎます（上限 ${maxBytes} バイト）`);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpProblem(400, 'JSON の形式が不正です');
  }
}

/** 入力の検証（ライブラリを使わない最小の例。項目が多いなら zod 等に置き換える）。未知の項目は拒否する。 */
export function validateCreateTodo(body: unknown): CreateTodoInput {
  const errors: FieldError[] = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpProblem(422, '入力が不正です', { errors: [{ field: '', message: 'オブジェクトを送ってください' }] });
  const b = body as Record<string, unknown>;
  for (const k of Object.keys(b)) if (!['title', 'dueDate'].includes(k)) errors.push({ field: k, message: '未知の項目です' });
  if (typeof b.title !== 'string' || b.title.trim().length === 0) errors.push({ field: 'title', message: '必須です（文字列）' });
  else if (b.title.length > 200) errors.push({ field: 'title', message: '200 文字以内にしてください' });
  if (b.dueDate !== undefined && (typeof b.dueDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.dueDate) || Number.isNaN(Date.parse(b.dueDate)))) {
    errors.push({ field: 'dueDate', message: 'YYYY-MM-DD 形式の日付にしてください' });
  }
  if (errors.length) throw new HttpProblem(422, '入力が不正です', { errors });
  return { title: (b.title as string).trim(), dueDate: b.dueDate as string | undefined };
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** 例外を problem+json に変える共通の包み。想定外の例外は 500（中身は返さず、invocationId でログと突き合わせる）。 */
function withProblems(handler: (req: HttpRequest, ctx: InvocationContext) => Promise<HttpResponseInit>) {
  return async (req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof HttpProblem) return problem(e.status, e.title, { ...e.extra, instance: ctx.invocationId });
      ctx.error('想定外のエラー', e);
      return problem(500, 'サーバーでエラーが発生しました', { instance: ctx.invocationId });
    }
  };
}

/** ハンドラー一式を作る（依存を注入）。 */
export function createHttpHandlers(store: TodoStore) {
  return {
    /** GET /api/healthz（anonymous）。App Service / Front Door のヘルスチェックから呼ぶ。依存先が落ちていれば 503。 */
    health: async (_req: HttpRequest, ctx: InvocationContext): Promise<HttpResponseInit> => {
      try {
        await Promise.race([store.ping(), new Promise((_r, rej) => setTimeout(() => rej(new Error('timeout')), 3000).unref())]);
        return { status: 200, headers: { 'cache-control': 'no-store' }, jsonBody: { status: 'ok' } };
      } catch (e) {
        ctx.warn('ヘルスチェック失敗', e);
        return problem(503, '依存先に接続できません');
      }
    },

    /** GET /api/todos/{id} */
    getTodo: withProblems(async (req) => {
      const id = req.params.id ?? '';
      if (!ID.test(id)) throw new HttpProblem(400, 'id の形式が不正です');
      const todo = await store.get(id);
      if (!todo) throw new HttpProblem(404, 'Todo が見つかりません', { detail: `id=${id}` });
      return { status: 200, jsonBody: todo };
    }),

    /** POST /api/todos */
    createTodo: withProblems(async (req, ctx) => {
      const input = validateCreateTodo(await readJsonBody(req));
      const todo = await store.create(input);
      ctx.log(`Todo を作成しました: ${todo.id}`);
      return { status: 201, headers: { location: `/api/todos/${encodeURIComponent(todo.id)}` }, jsonBody: todo };
    }),
  };
}

/**
 * 関数を登録する（エントリーポイント、package.json の "main" が指すファイルから 1 回呼ぶ）。
 * authLevel 'function' は関数キー（x-functions-key ヘッダー）が必要。Entra 認証（App Service 認証 / API Management）を前段に置くなら 'anonymous' でもよい。
 */
export function registerHttpFunctions(store: TodoStore): void {
  const h = createHttpHandlers(store);
  app.http('health', { methods: ['GET'], authLevel: 'anonymous', route: 'healthz', handler: h.health });
  app.http('getTodo', { methods: ['GET'], authLevel: 'function', route: 'todos/{id}', handler: h.getTodo });
  app.http('createTodo', { methods: ['POST'], authLevel: 'function', route: 'todos', handler: h.createTodo });
}
