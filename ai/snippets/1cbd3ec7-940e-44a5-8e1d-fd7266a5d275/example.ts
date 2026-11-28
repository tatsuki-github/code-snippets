/**
 * 使用例: フロントエンド（React / Next.js など）から Workers の API を型付きで呼ぶ。
 *
 * サーバー側（Worker の src/index.ts）:
 *   import { createRpcApp } from './rpcServer';
 *   export default createRpcApp();          // 本番はストアを D1 に置き換える
 * クライアント側は `import type { AppType } from '<サーバーのパス>/rpcServer'` だけを使う（モノレポなら共有パッケージに置く）。
 * 別オリジンから呼ぶならサーバーに hono/cors を足す（honoWorkerApi.ts を参照）。
 */
import { ApiError, createApiClient, unwrap } from './honoRpcClient';

const api = createApiClient({
  baseUrl: 'https://api.example.com',
  getToken: async () => sessionStorage.getItem('access_token') ?? undefined, // 実際は認証 SDK の getAccessToken() など
  timeoutMs: 8000,
});

export async function addTodo(title: string, due?: string) {
  try {
    return await unwrap(api.api.todos.$post({ json: { title, due } })); // 型: Todo
  } catch (err) {
    if (err instanceof ApiError && err.code === 'duplicate') return null; // 画面で「すでにある」と出す
    if (err instanceof ApiError && err.status === 400) console.warn('入力の誤り', err.issues);
    throw err;
  }
}

export async function openTodos(signal?: AbortSignal) {
  // signal（React の useEffect の後片付けなど）で中断できる。limit は既定値があるので省略可。
  const { items } = await unwrap(api.api.todos.$get({ query: { done: 'false' } }, { init: { signal } }));
  return items;
}

export async function completeTodo(id: string) {
  const res = await api.api.todos[':id'].$patch({ param: { id }, json: { done: true } });
  if (res.status === 404) return undefined; // 状態コードで絞ると本文の型が決まる
  if (!res.ok) throw new Error(`更新に失敗: ${res.status}`);
  return res.json();
}

// Worker から別の Worker を Service Binding で呼ぶ場合（ネットワークを経由しない）:
//   const internal = createApiClient({ baseUrl: 'https://internal', fetch: (input, init) => env.TODO_API.fetch(new Request(input, init)) });
