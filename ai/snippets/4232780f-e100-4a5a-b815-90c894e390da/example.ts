import { createHealth } from './healthChecks';

// DB は必須、検索エンジンは落ちていても一部機能だけ止めて動かす
const health = createHealth(
  [
    { name: 'postgres', check: async () => void (await Promise.resolve('SELECT 1 の代わり')) },
    {
      name: 'search',
      critical: false,
      timeoutMs: 500,
      check: async (signal) => {
        const res = await fetch('http://search.internal:9200/_cluster/health', { signal }).catch(() => null);
        if (!res?.ok) throw new Error('search unavailable');
        const body = (await res.json()) as { status: string };
        return body.status === 'green' ? undefined : { status: 'warn', detail: `cluster ${body.status}` };
      },
    },
  ],
  { version: '2026.11.24' },
);

// fetch ハンドラーの先頭に置く
export async function fetchHandler(req: Request): Promise<Response> {
  return (await health.handle(req)) ?? new Response('app');
}

// SIGTERM を受けたら readiness を 503 にし、振り分けから外れるのを待ってから停止する
process.once('SIGTERM', () => {
  health.markShuttingDown();
  setTimeout(() => process.exit(0), 10_000);
});

console.log((await health.readiness()).status); // 検索が落ちていれば degraded（200）、DB が落ちていれば unavailable（503）
