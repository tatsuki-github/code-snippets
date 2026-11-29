import { describe, expect, it } from 'vitest';
import { gateChatCanary } from './chatCanarySlo';

const ok = (ms: number) => ({ ok: true as const, firstTokenMs: ms });
const fail = { ok: false as const };
const policy = { minimum: 10, maxP95Ms: 200, maxErrorRate: 0.1 };
const samples = (n: number, step = 10) => Array.from({ length: n }, (_, i) => ok((i + 1) * step));

describe('chatCanarySlo', () => {
  it('件数・p95 の遅延・エラー率がすべて基準内なら合格（p95 は並べた 95 番目の値）', () => {
    expect(gateChatCanary(samples(20), policy)).toEqual({ ok: true, p95: 190, errorRate: 0, reasons: [] });
  });
  it('p95 が基準を超えたら latency', () => {
    expect(gateChatCanary(samples(20, 20), policy)).toMatchObject({ ok: false, p95: 380, reasons: ['latency'] });
  });
  it('エラー率が基準を超えたら errors。基準ちょうどは合格', () => {
    expect(gateChatCanary([...samples(18), fail, fail], policy)).toMatchObject({ ok: true, errorRate: 0.1 });
    expect(gateChatCanary([...samples(17), fail, fail, fail], policy)).toMatchObject({ ok: false, reasons: ['errors'] });
  });
  it('標本が最小件数に満たない・成功が 1 件も無いなら insufficient（良い結果とみなさない）', () => {
    expect(gateChatCanary(samples(5), policy)).toMatchObject({ ok: false, reasons: ['insufficient'] });
    expect(gateChatCanary([], policy)).toEqual({ ok: false, p95: null, errorRate: null, reasons: ['insufficient'] });
    expect(gateChatCanary(Array(10).fill(fail), policy)).toMatchObject({ ok: false, p95: null, errorRate: 1, reasons: ['insufficient', 'errors'] });
  });
  it('不正な基準・標本は拒否する', () => {
    expect(() => gateChatCanary([], { ...policy, minimum: 0 })).toThrow(TypeError);
    expect(() => gateChatCanary([], { ...policy, maxErrorRate: 1.5 })).toThrow(TypeError);
    expect(() => gateChatCanary([ok(-1)], policy)).toThrow(TypeError);
    expect(() => gateChatCanary([ok(NaN)], policy)).toThrow(TypeError);
    expect(() => gateChatCanary([{ ok: 'yes' } as never], policy)).toThrow(TypeError);
  });
});
