import { describe, expect, it, vi } from 'vitest';
import { createHealth } from './healthChecks';

describe('createHealth', () => {
  it('critical の障害は 503、そうでない障害・警告は degraded の 200。例外の中身は出さない', async () => {
    const h = createHealth([
      { name: 'db', check: async () => {} },
      { name: 'search', critical: false, check: async () => { throw new Error('connect ECONNREFUSED postgres://admin:secret@db'); } },
      { name: 'disk', critical: false, check: async () => ({ status: 'warn', detail: '残り 8%' }) },
    ]);
    const r = await h.readiness();
    expect(r).toMatchObject({ status: 'degraded', httpStatus: 200 });
    expect(r.checks.map((c) => [c.name, c.status, c.detail])).toEqual([['db', 'pass', undefined], ['search', 'fail', 'check failed'], ['disk', 'warn', '残り 8%']]);
    expect(JSON.stringify(r)).not.toContain('secret');
    const down = createHealth([{ name: 'db', check: async () => { throw new Error('x'); } }]);
    expect(await down.readiness()).toMatchObject({ status: 'unavailable', httpStatus: 503 });
  });

  it('タイムアウトした確認は fail にし、signal で止められる', async () => {
    vi.useFakeTimers();
    try {
      let aborted = false;
      const h = createHealth([{ name: 'slow', timeoutMs: 100, check: (signal) => new Promise((r) => signal.addEventListener('abort', () => { aborted = true; r(); })) }]);
      const p = h.readiness();
      await vi.advanceTimersByTimeAsync(150);
      const r = await p;
      expect(r.checks[0]).toMatchObject({ status: 'fail', detail: 'timeout after 100ms' });
      expect(aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('結果を cacheMs の間使い回し、同時の確認は 1 回にまとめる', async () => {
    let t = 0;
    const check = vi.fn(async () => {});
    const h = createHealth([{ name: 'db', check }], { cacheMs: 1000, now: () => t });
    await Promise.all([h.readiness(), h.readiness(), h.readiness()]);
    expect(check).toHaveBeenCalledTimes(1);
    t = 999;
    await h.readiness();
    expect(check).toHaveBeenCalledTimes(1);
    t = 1000;
    await h.readiness();
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('停止中は readiness を 503 にし、liveness は 200 のまま。handle は /healthz・/readyz だけに応答', async () => {
    const h = createHealth([{ name: 'db', check: async () => {} }], { version: '1.2.3' });
    expect((await h.handle(new Request('http://x/readyz')))!.status).toBe(200);
    h.markShuttingDown();
    const ready = (await h.handle(new Request('http://x/readyz')))!;
    expect(ready.status).toBe(503);
    expect((await ready.json()).status).toBe('unavailable');
    const live = (await h.handle(new Request('http://x/healthz')))!;
    expect(live.status).toBe(200);
    expect(await live.json()).toEqual({ status: 'ok', httpStatus: 200, version: '1.2.3' });
    expect(live.headers.get('cache-control')).toBe('no-store');
    expect(await h.handle(new Request('http://x/orders'))).toBeNull();
    expect(() => createHealth([{ name: 'a', check: async () => {} }, { name: 'a', check: async () => {} }])).toThrow(/duplicate/);
  });
});
