import { describe, expect, it, vi } from 'vitest';
import { createLimiter, keyed, LimiterRejectedError, LimiterTimeoutError } from './concurrencyLimiter';

const deferred = () => {
  let resolve!: () => void;
  const p = new Promise<void>((r) => (resolve = r));
  return { p, resolve };
};

describe('createLimiter', () => {
  it('同時実行数を超えず、空いたら優先度順・到着順に実行する', async () => {
    const lim = createLimiter({ maxConcurrent: 2 });
    let running = 0;
    let peak = 0;
    const order: string[] = [];
    const gates = new Map<string, ReturnType<typeof deferred>>();
    const job = (id: string, priority = 0) =>
      lim.run(async () => {
        running++;
        peak = Math.max(peak, running);
        order.push(id);
        const g = deferred();
        gates.set(id, g);
        await g.p;
        running--;
      }, { priority });
    const all = [job('a'), job('b'), job('c'), job('d', 5), job('e')];
    await Promise.resolve();
    expect(lim.stats()).toEqual({ active: 2, queued: 3, maxConcurrent: 2 });
    gates.get('a')!.resolve();
    await vi.waitFor(() => expect(order).toContain('d'));
    gates.get('b')!.resolve();
    await vi.waitFor(() => expect(order).toHaveLength(4));
    for (const id of ['d', 'c']) gates.get(id)!.resolve();
    await vi.waitFor(() => expect(order).toHaveLength(5));
    gates.get('e')!.resolve();
    await Promise.all(all);
    expect(order).toEqual(['a', 'b', 'd', 'c', 'e']);
    expect(peak).toBe(2);
    expect(lim.stats().active).toBe(0);
  });

  it('待ち行列が満杯なら 429、待ちすぎたら 503。失敗した処理も枠を返す', async () => {
    vi.useFakeTimers();
    try {
      const lim = createLimiter({ name: 'pdf', maxConcurrent: 1, maxQueue: 1, queueTimeoutMs: 100 });
      const g = deferred();
      const first = lim.run(() => g.p);
      const second = lim.run(() => 'x').catch((e) => e);
      await expect(lim.run(() => 'y')).rejects.toBeInstanceOf(LimiterRejectedError);
      await vi.advanceTimersByTimeAsync(150);
      const e = await second;
      expect(e).toBeInstanceOf(LimiterTimeoutError);
      expect(e.status).toBe(503);
      g.resolve();
      await first;
      await expect(lim.run(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
      expect(await lim.run(() => 'free')).toBe('free');
    } finally {
      vi.useRealTimers();
    }
  });

  it('AbortSignal で待機を取り消すと、行列から外れて次へ進む', async () => {
    const lim = createLimiter({ maxConcurrent: 1 });
    const g = deferred();
    const first = lim.run(() => g.p);
    const ctrl = new AbortController();
    const waiting = lim.run(() => 'never', { signal: ctrl.signal }).catch((e) => e.name);
    const third = lim.run(() => 'third');
    ctrl.abort();
    expect(await waiting).toBe('AbortError');
    expect(lim.stats().queued).toBe(1);
    g.resolve();
    await first;
    expect(await third).toBe('third');
    const done = new AbortController();
    done.abort();
    await expect(lim.run(() => 1, { signal: done.signal })).rejects.toBeTruthy();
    expect(() => createLimiter({ maxConcurrent: 0 })).toThrow(RangeError);
  });
});

describe('keyed', () => {
  it('キーごとに上限を持ち、使い終わったキーは捨てる', async () => {
    const k = keyed({ maxConcurrent: 1, maxQueue: 0 });
    const g = deferred();
    const a = k.run('a', () => g.p);
    expect(await k.run('b', () => 'b')).toBe('b'); // 別キーは待たない
    await expect(k.run('a', () => 'a2')).rejects.toBeInstanceOf(LimiterRejectedError);
    expect(k.size()).toBe(1);
    g.resolve();
    await a;
    expect(k.size()).toBe(0);
  });
});
