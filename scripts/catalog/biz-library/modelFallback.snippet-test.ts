import { describe, expect, it } from 'vitest';
import { AllModelsFailedError, ModelFallback, retryableError } from './modelFallback';

const http = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

describe('modelFallback', () => {
  it('主モデルが 429 / 503 なら次のモデルへ。成功したモデルと失敗の記録を返す', async () => {
    const f = new ModelFallback({ models: ['a', 'b', 'c'] });
    const r = await f.run(async (m) => { if (m !== 'c') throw http(m === 'a' ? 429 : 503); return 'ok'; });
    expect(r.model).toBe('c');
    expect(r.attempts.map((a) => a.model)).toEqual(['a', 'b']);
  });
  it('400 / 401 は他のモデルでも同じなので、すぐ投げ直す', async () => {
    const f = new ModelFallback({ models: ['a', 'b'] });
    const seen: string[] = [];
    await expect(f.run(async (m) => { seen.push(m); throw http(400); })).rejects.toMatchObject({ status: 400 });
    expect(seen).toEqual(['a']);
  });
  it('全部失敗したら AllModelsFailedError（試行の一覧つき）', async () => {
    const f = new ModelFallback({ models: ['a', 'b'] });
    const e = await f.run(async () => { throw http(500); }).catch((x) => x);
    expect(e).toBeInstanceOf(AllModelsFailedError);
    expect(e.attempts).toHaveLength(2);
  });
  it('続けて失敗したモデルはクールダウン中は後回しになり、時間が過ぎたら先頭に戻る', async () => {
    let t = 0;
    const f = new ModelFallback({ models: ['a', 'b'], cooldownMs: 1000, failuresBeforeCooldown: 2, now: () => t });
    const bad = async (m: string) => { if (m === 'a') throw http(503); return m; };
    await f.run(bad); await f.run(bad); // a が 2 回連続で失敗
    expect(f.coolingDown()).toEqual(['a']);
    const order: string[] = [];
    await f.run(async (m) => { order.push(m); return m; });
    expect(order).toEqual(['b']); // a は試さない
    t = 1000;
    expect(f.coolingDown()).toEqual([]);
    const order2: string[] = [];
    await f.run(async (m) => { order2.push(m); return m; });
    expect(order2).toEqual(['a']);
  });
  it('成功すると失敗回数がリセットされる（1 回ずつの失敗ではクールダウンしない）', async () => {
    let n = 0;
    const f = new ModelFallback({ models: ['a', 'b'], failuresBeforeCooldown: 2 });
    for (let i = 0; i < 4; i++) await f.run(async (m) => { if (m === 'a' && n++ % 2 === 0) throw http(500); return m; });
    expect(f.coolingDown()).toEqual([]);
  });
  it('タイムアウトは次のモデルへ回す（signal で中断される）', async () => {
    const f = new ModelFallback({ models: ['slow', 'fast'], timeoutMs: 20 });
    const r = await f.run((m, signal) => m === 'fast' ? Promise.resolve('ok') : new Promise((_, rej) => signal.addEventListener('abort', () => rej(signal.reason))));
    expect(r.model).toBe('fast');
    expect((r.attempts[0]!.error as Error).name).toBe('TimeoutError');
  });
  it('retryableError の判定', () => {
    for (const s of [408, 429, 500, 502, 529]) expect(retryableError(http(s))).toBe(true);
    for (const s of [400, 401, 403, 404, 422]) expect(retryableError(http(s))).toBe(false);
    expect(retryableError({ code: 'ECONNRESET' })).toBe(true);
    expect(retryableError(new Error('x'))).toBe(false);
    expect(retryableError(null)).toBe(false);
  });
  it('models が空なら例外', () => {
    expect(() => new ModelFallback({ models: [] })).toThrow();
  });
});
