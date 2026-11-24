import { describe, expect, it, vi } from 'vitest';
import { CircuitOpenError, CircuitTimeoutError, createCircuitBreaker } from './circuitBreaker';

const fail = () => Promise.reject(new Error('down'));
const ok = () => Promise.resolve('ok');

describe('createCircuitBreaker', () => {
  it('最小件数に満たないうちは遮断せず、失敗率がしきい値に達したら open にする', async () => {
    let t = 0;
    const cb = createCircuitBreaker({ name: 'x', minCalls: 4, failureRate: 0.5, now: () => t });
    await expect(cb.run(fail)).rejects.toThrow('down');
    await expect(cb.run(fail)).rejects.toThrow('down');
    await cb.run(ok);
    expect(cb.state).toBe('closed'); // 3 件はまだ判定しない
    await expect(cb.run(fail)).rejects.toThrow('down'); // 4 件中 3 件失敗
    expect(cb.state).toBe('open');
    t = 1000;
    const err = await cb.run(ok).catch((e) => e);
    expect(err).toBeInstanceOf(CircuitOpenError);
    expect(err.retryAfterMs).toBe(14_000);
  });

  it('期間外の古い失敗は数えない', async () => {
    let t = 0;
    const cb = createCircuitBreaker({ name: 'x', minCalls: 2, windowMs: 1000, now: () => t });
    await cb.run(fail).catch(() => {}); // t=0 の失敗は 1000ms の期間から外れる
    t = 2000;
    await cb.run(ok);
    await cb.run(ok);
    await cb.run(fail).catch(() => {});
    expect(cb.stats()).toMatchObject({ state: 'closed', calls: 3, failures: 1 }); // 3 件中 1 件 < 50%
    await cb.run(fail).catch(() => {});
    expect(cb.state).toBe('open'); // 4 件中 2 件 = 50% でちょうど遮断
  });

  it('half-open は同時試行を制限し、連続成功で closed、失敗で open に戻る', async () => {
    let t = 0;
    const changes: string[] = [];
    const cb = createCircuitBreaker({ name: 'x', minCalls: 1, openMs: 100, successThreshold: 2, now: () => t, onStateChange: (a, b) => changes.push(`${a}>${b}`) });
    await cb.run(fail).catch(() => {});
    t = 100;
    expect(cb.state).toBe('half-open');
    let release!: (v: string) => void;
    const slow = cb.run(() => new Promise<string>((r) => (release = r)));
    await expect(cb.run(ok)).rejects.toBeInstanceOf(CircuitOpenError); // 試行は 1 件まで
    release('ok');
    await slow;
    expect(cb.state).toBe('half-open');
    await cb.run(ok);
    expect(cb.state).toBe('closed');
    await cb.run(fail).catch(() => {});
    t = 300;
    await cb.run(fail).catch(() => {});
    expect(cb.state).toBe('open');
    expect(changes).toEqual(['closed>open', 'open>half-open', 'half-open>closed', 'closed>open', 'open>half-open', 'half-open>open']);
  });

  it('isFailure で除外した例外は遮断に数えず、タイムアウトは必ず失敗に数える', async () => {
    vi.useFakeTimers();
    try {
      const cb = createCircuitBreaker({ name: 'x', minCalls: 2, timeoutMs: 50, isFailure: (e) => (e as Error).message !== 'bad request' });
      await cb.run(() => Promise.reject(new Error('bad request'))).catch(() => {});
      await cb.run(() => Promise.reject(new Error('bad request'))).catch(() => {});
      expect(cb.stats()).toMatchObject({ state: 'closed', calls: 2, failures: 0 });
      const p = cb.run(() => new Promise(() => {}));
      const caught = p.catch((e) => e);
      await vi.advanceTimersByTimeAsync(60);
      expect(await caught).toBeInstanceOf(CircuitTimeoutError);
      expect(cb.stats().failures).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('同期的に例外を投げる関数も失敗として扱い、手動の遮断・復帰ができる', async () => {
    const cb = createCircuitBreaker({ name: 'x', minCalls: 1 });
    await expect(cb.run(() => { throw new Error('sync'); })).rejects.toThrow('sync');
    expect(cb.state).toBe('open');
    cb.reset();
    expect(cb.state).toBe('closed');
    cb.forceOpen();
    await expect(cb.run(ok)).rejects.toBeInstanceOf(CircuitOpenError);
    expect(() => createCircuitBreaker({ name: 'x', failureRate: 0 })).toThrow(RangeError);
  });
});
