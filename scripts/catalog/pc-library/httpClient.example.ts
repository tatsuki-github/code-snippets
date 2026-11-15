import { createCircuitBreaker, createHttpClient, createRateLimiter, graphql, HttpError, paginate } from './httpClient';

const api = createHttpClient({
  baseUrl: 'https://api.example.com/v1', // 相対パスだけを使う（別のオリジンへは送らない）
  headers: { authorization: `Bearer ${process.env.API_TOKEN ?? ''}` },
  timeoutMs: 10_000, // 1 回の試行のタイムアウト
  retry: { retries: 3, baseMs: 500, maxMs: 20_000 }, // 指数バックオフ + ジッター。Retry-After があれば従う
  rateLimiter: createRateLimiter({ perSecond: 5, burst: 5 }), // 秒間 5 件まで
  circuitBreaker: createCircuitBreaker({ failureThreshold: 5, resetMs: 30_000 }), // 連続で失敗したら 30 秒は呼ばない
});

try {
  const { data } = await api.get<{ name: string }>('/me'); // GET・PUT・DELETE は自動で再試行
  console.log(data.name);
  // POST は、冪等キーを付けたときだけ再試行する（再試行でも同じキーを送るので、二重に作られない）
  await api.post('/orders', { json: { item: 'x' }, idempotencyKey: true });
} catch (e) {
  if (e instanceof HttpError) console.error(e.status, e.body); // 4xx / 5xx（再試行しても失敗）
  else throw e; // NetworkError（通信・タイムアウト）や CircuitOpenError
}

// ページング（page / offset / cursor / Link ヘッダー）を 1 件ずつ
for await (const user of paginate<{ id: number }>(api, '/users', { strategy: { type: 'cursor', nextCursor: (d) => d.next }, extract: (d) => d.items })) console.log(user.id);

// GraphQL
const data = await graphql<{ viewer: { login: string } }>(api, '/graphql', 'query { viewer { login } }');
console.log(data.viewer.login);
