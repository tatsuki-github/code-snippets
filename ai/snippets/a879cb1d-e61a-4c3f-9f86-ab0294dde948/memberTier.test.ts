import { describe, expect, it } from 'vitest';
import { TierError, nextTier, tierFor, tierProgress } from './memberTier';

const tiers = [{ name: 'ゴールド', minValue: 150_000 }, { name: 'レギュラー', minValue: 0 }, { name: 'シルバー', minValue: 50_000 }]; // 順不同でよい

describe('memberTier', () => {
  it('境界値: 基準ちょうどで昇格、1 円足りなければ手前', () => {
    expect(tierFor(tiers, 0).name).toBe('レギュラー');
    expect(tierFor(tiers, 49_999).name).toBe('レギュラー');
    expect(tierFor(tiers, 50_000).name).toBe('シルバー');
    expect(tierFor(tiers, 150_000).name).toBe('ゴールド');
    expect(tierFor(tiers, 10_000_000).name).toBe('ゴールド');
  });
  it('進捗: シルバーで 120,000 → あと 30,000 でゴールド、比率 0.7。最上位は next=null', () => {
    const p = tierProgress(tiers, 120_000);
    expect(p.current.name).toBe('シルバー');
    expect(p.next?.name).toBe('ゴールド');
    expect(p.remaining).toBe(30_000);
    expect(p.ratio).toBeCloseTo(0.7, 10);
    expect(tierProgress(tiers, 200_000)).toMatchObject({ next: null, remaining: 0, ratio: 1 });
  });
  it('昇格は一気に、降格は 1 段ずつ。維持は kept', () => {
    expect(nextTier(tiers, 'レギュラー', 200_000)).toMatchObject({ change: 'promoted', tier: { name: 'ゴールド' } });
    expect(nextTier(tiers, 'ゴールド', 20_000)).toMatchObject({ change: 'demoted', tier: { name: 'シルバー' } });
    expect(nextTier(tiers, 'シルバー', 20_000)).toMatchObject({ change: 'demoted', tier: { name: 'レギュラー' } });
    expect(nextTier(tiers, 'シルバー', 60_000)).toMatchObject({ change: 'kept', tier: { name: 'シルバー' } });
    expect(nextTier(tiers, 'レギュラー', 0)).toMatchObject({ change: 'kept' });
  });
  it('降格を即時にするオプション', () => {
    expect(nextTier(tiers, 'ゴールド', 20_000, { gradual: false }).tier.name).toBe('レギュラー');
  });
  it('不正な設定・入力は例外', () => {
    expect(() => tierFor([], 1)).toThrow(TierError);
    expect(() => tierFor([{ name: 'a', minValue: 10 }], 1)).toThrow(TierError); // 0 から始まらない
    expect(() => tierFor([{ name: 'a', minValue: 0 }, { name: 'b', minValue: 0 }], 1)).toThrow(TierError);
    expect(() => tierFor([{ name: 'a', minValue: 0 }, { name: 'a', minValue: 5 }], 1)).toThrow(TierError);
    expect(() => tierFor(tiers, -1)).toThrow(TierError);
    expect(() => tierFor(tiers, Number.NaN)).toThrow(TierError);
    expect(() => nextTier(tiers, 'プラチナ', 1)).toThrow(TierError);
  });
});
