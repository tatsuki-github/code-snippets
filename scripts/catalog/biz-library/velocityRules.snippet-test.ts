import { describe, expect, it } from 'vitest';
import { VelocityChecker, type VelocityEvent } from './velocityRules';

const ev = (ts: number, keys: Record<string, string>, extra: Partial<VelocityEvent> = {}): VelocityEvent => ({ ts, keys, ...extra });

describe('velocityRules', () => {
  it('回数: 窓内で上限を超えた回から review（3 回まではよい）', () => {
    const v = new VelocityChecker([{ name: 'n', by: 'card', windowMs: 600_000, maxCount: 3, action: 'review' }]);
    const r = [0, 1, 2, 3].map((i) => v.check(ev(i * 1000, { card: 'c1' })).decision);
    expect(r).toEqual(['allow', 'allow', 'allow', 'review']);
  });
  it('窓から外れた古い試行は数えない（ちょうど窓の長さ前は外れる）', () => {
    const v = new VelocityChecker([{ name: 'n', by: 'card', windowMs: 1000, maxCount: 1, action: 'block' }]);
    expect(v.check(ev(0, { card: 'c' })).decision).toBe('allow');
    expect(v.check(ev(999, { card: 'c' })).decision).toBe('block');
    expect(v.check(ev(2000, { card: 'c' })).decision).toBe('allow'); // 0 と 999 は窓の外
  });
  it('金額の合計。単位ごとに独立（別カードは別枠）', () => {
    const v = new VelocityChecker([{ name: 'amt', by: 'user', windowMs: 86_400_000, maxAmount: 300_000, action: 'review' }]);
    expect(v.check(ev(0, { user: 'u1' }, { amount: 200_000 })).decision).toBe('allow');
    expect(v.check(ev(1, { user: 'u2' }, { amount: 200_000 })).decision).toBe('allow');
    const r = v.check(ev(2, { user: 'u1' }, { amount: 100_001 }));
    expect(r.decision).toBe('review');
    expect(r.hits[0]!.reason).toContain('300001');
  });
  it('異なる値の数: 同じ IP から 6 種類のカードを試したら block', () => {
    const v = new VelocityChecker([{ name: 'ip', by: 'ip', windowMs: 3_600_000, maxDistinct: { field: 'card', max: 5 }, action: 'block' }]);
    const out = Array.from({ length: 7 }, (_, i) => v.check(ev(i, { ip: '1.1.1.1' }, { attrs: { card: `c${i % 6}` } })).decision);
    expect(out).toEqual(['allow', 'allow', 'allow', 'allow', 'allow', 'block', 'block']);
    expect(v.check(ev(8, { ip: '1.1.1.1' }, { attrs: { card: 'c0' } })).decision).toBe('block'); // 既出のカードでも窓内は 6 種類のまま
  });
  it('複数のルールで block が優先。キーが無いイベントは対象外', () => {
    const v = new VelocityChecker([
      { name: 'a', by: 'card', windowMs: 1000, maxCount: 0, action: 'review' },
      { name: 'b', by: 'ip', windowMs: 1000, maxCount: 0, action: 'block' },
    ]);
    expect(v.check(ev(0, { card: 'c', ip: 'i' })).decision).toBe('block');
    expect(v.check(ev(0, { card: 'c' })).decision).toBe('review');
    expect(v.check(ev(0, {})).decision).toBe('allow');
  });
  it('prune で古い記録を捨てる。不正なルールは例外', () => {
    const v = new VelocityChecker([{ name: 'n', by: 'card', windowMs: 1000, maxCount: 1, action: 'block' }]);
    v.check(ev(0, { card: 'c' }));
    v.prune(5000);
    expect(v.check(ev(5000, { card: 'c' })).decision).toBe('allow');
    expect(() => new VelocityChecker([{ name: 'x', by: 'a', windowMs: 0, maxCount: 1, action: 'block' }])).toThrow(RangeError);
    expect(() => new VelocityChecker([{ name: 'x', by: 'a', windowMs: 1, action: 'block' }])).toThrow(RangeError);
  });
});
