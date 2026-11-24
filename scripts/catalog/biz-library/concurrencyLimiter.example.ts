import { createLimiter, keyed, LimiterRejectedError } from './concurrencyLimiter';

// PDF 生成は重いので同時 2 件まで。待ちは 20 件・10 秒まで
const pdf = createLimiter({ name: 'pdf', maxConcurrent: 2, maxQueue: 20, queueTimeoutMs: 10_000 });
const render = (id: number) => new Promise<string>((r) => setTimeout(() => r(`invoice-${id}.pdf`), 50));

const results = await Promise.all([1, 2, 3, 4].map((id) => pdf.run(() => render(id), { priority: id === 4 ? 10 : 0 })));
console.log(results); // 4 件とも完成（同時に動くのは 2 件まで。id=4 は優先して先に実行）

// テナントごとに同時 1 件まで（1 社の一括処理で他社が待たされない）
const perTenant = keyed({ maxConcurrent: 1, maxQueue: 0 });
await perTenant.run('tenant-a', () => render(10));
try {
  await Promise.all([perTenant.run('tenant-b', () => render(11)), perTenant.run('tenant-b', () => render(12))]);
} catch (e) {
  if (e instanceof LimiterRejectedError) console.log(e.status); // 429（2 件目は待てないので断る）
}
