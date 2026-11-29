import { describe, expect, it } from 'vitest';
import { BudgetExceededError, CostTracker, computeCost } from './llmCost';

const pricing = { inputPerMTok: 3, outputPerMTok: 15 };

describe('llmCost', () => {
  it('入力・出力のトークン数に 100 万トークンあたりの単価を掛けて費用にする', () => {
    expect(computeCost({ input_tokens: 1_000_000, output_tokens: 500_000 }, pricing)).toBeCloseTo(10.5);
    expect(computeCost({ input_tokens: 0, output_tokens: 0 }, pricing)).toBe(0);
  });
  it('キャッシュの単価を省略したら入力単価で計算し、指定すればそれを使う', () => {
    const usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 1_000_000, cache_read_input_tokens: 1_000_000 };
    expect(computeCost(usage, pricing)).toBeCloseTo(6);
    expect(computeCost(usage, { ...pricing, cacheWritePerMTok: 3.75, cacheReadPerMTok: 0.3 })).toBeCloseTo(4.05);
  });
  it('累計費用をキーごとに記録し、費用の大きい順に報告する（トークン数は入力＋出力）', () => {
    const t = new CostTracker({ inputPerMTok: 1, outputPerMTok: 1 });
    expect(t.record('a', { input_tokens: 500_000, output_tokens: 0 })).toBeCloseTo(0.5);
    t.record('b', { input_tokens: 1_000_000, output_tokens: 1_000_000 });
    t.record('a', { input_tokens: 100_000, output_tokens: 100_000 });
    expect(t.report()).toEqual([{ key: 'b', cost: 2, tokens: 2_000_000 }, { key: 'a', cost: expect.closeTo(0.7), tokens: 700_000 }]);
    expect(t.total).toBeCloseTo(2.7);
  });
  it('キーごとの上限に達したら、そのキーだけ呼び出し前に止める（ちょうど到達も止める）', () => {
    const t = new CostTracker({ inputPerMTok: 1, outputPerMTok: 1 }, { perKey: 1 });
    t.record('a', { input_tokens: 1_000_000, output_tokens: 0 });
    expect(() => t.assertWithin('a')).toThrow(BudgetExceededError);
    expect(() => t.assertWithin('b')).not.toThrow();
  });
  it('全体の上限に達したら、どのキーも止める（エラーのキーは (total)）', () => {
    const t = new CostTracker({ inputPerMTok: 1, outputPerMTok: 1 }, { total: 1 });
    t.record('a', { input_tokens: 1_000_000, output_tokens: 0 });
    try { t.assertWithin('other'); expect.unreachable(); } catch (e) {
      expect(e).toBeInstanceOf(BudgetExceededError);
      expect((e as BudgetExceededError).key).toBe('(total)');
      expect((e as BudgetExceededError).limit).toBe(1);
    }
  });
  it('上限が無ければ止めない', () => {
    const t = new CostTracker(pricing);
    t.record('a', { input_tokens: 9e9, output_tokens: 9e9 });
    expect(() => t.assertWithin('a')).not.toThrow();
  });
});
