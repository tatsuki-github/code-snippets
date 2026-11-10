
import { describe, expect, it } from 'vitest';
import { createIdempotency, IdempotencyConflictError } from './idempotency';

describe('idempotency', () => {
  it('同じキーは 1 回だけ実行し、同時実行も統合する', async () => {
    const idem = createIdempotency<number>();
    let n = 0;
    const slow = async () => { await new Promise((r) => setTimeout(r, 20)); return ++n; };
    const [a, b] = await Promise.all([idem.run('k', 'fp', slow), idem.run('k', 'fp', slow)]);
    expect([a, b, n]).toEqual([1, 1, 1]);
    expect(await idem.run('k', 'fp', slow)).toBe(1);
  });
  it('別内容での再利用は 422、失敗は記録されず再試行できる、TTL で期限切れ', async () => {
    let t = 0;
    const idem = createIdempotency<string>({ ttlMs: 100, now: () => t });
    await idem.run('k', 'a', async () => 'x');
    await expect(idem.run('k', 'b', async () => 'y')).rejects.toBeInstanceOf(IdempotencyConflictError);
    await expect(idem.run('f', 'a', async () => { throw new Error('boom'); })).rejects.toThrow('boom');
    expect(await idem.run('f', 'a', async () => 'ok')).toBe('ok');
    t = 101;
    expect(await idem.run('k', 'b', async () => 'new')).toBe('new');
    await expect(idem.run('', 'a', async () => 'x')).rejects.toThrow(RangeError);
  });
  it('maxEntries を超えても件数が増え続けない', async () => {
    const idem = createIdempotency<number>({ maxEntries: 5 });
    for (let i = 0; i < 50; i++) await idem.run(`k${i}`, 'f', async () => i);
    expect(idem.size()).toBeLessThanOrEqual(5);
  });
});
