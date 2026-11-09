import { describe, expect, it } from 'vitest';
import { canSpend, dailyAllowance, expectedSpend, pacingStatus, paceRatio, serveProbability, withinPace } from '../scripts/catalog/biz-library/budgetPacing';

describe('expectedSpend', () => {
  it('均等: 時刻に比例。0 時は 0、24 時は全額', () => {
    expect(expectedSpend(24000, 0)).toBe(0);
    expect(expectedSpend(24000, 720)).toBe(12000);
    expect(expectedSpend(24000, 90)).toBe(1500);
    expect(expectedSpend(24000, 1440)).toBe(24000);
  });
  it('時間帯の重み: 夜に集中する曲線では昼までの期待は少ない。時間の途中は比例', () => {
    const w = Array.from({ length: 24 }, (_, h) => (h >= 19 && h <= 22 ? 5 : 1)); // 合計 = 20 + 20 = 40
    expect(expectedSpend(40000, 12 * 60, w)).toBe(12000); // 12 時間 × 1
    expect(expectedSpend(40000, 19 * 60 + 30, w)).toBe(19000 + 2500); // 19 時台の半分 = 重み 2.5
    expect(expectedSpend(40000, 23 * 60, w)).toBe(39000);
    expect(expectedSpend(40000, 1440, w)).toBe(40000);
  });
  it('異常系', () => {
    expect(() => expectedSpend(-1, 0)).toThrow(RangeError);
    expect(() => expectedSpend(1, -1)).toThrow(RangeError);
    expect(() => expectedSpend(1, 1441)).toThrow(RangeError);
    expect(() => expectedSpend(1, 10, [1, 2])).toThrow(RangeError);
    expect(() => expectedSpend(1, 10, Array.from({ length: 24 }, () => 0))).toThrow(RangeError);
    expect(() => expectedSpend(1, 10, Array.from({ length: 24 }, (_, i) => (i === 0 ? -1 : 1)))).toThrow(RangeError);
  });
});

describe('pacing', () => {
  it('比と判定: 許容の範囲は順調', () => {
    expect(pacingStatus(1000, 1000)).toEqual({ ratio: 1, status: 'on_track' });
    expect(pacingStatus(1100, 1000).status).toBe('on_track'); // ちょうど 10% は順調
    expect(pacingStatus(1101, 1000).status).toBe('over');
    expect(pacingStatus(899, 1000).status).toBe('under');
    expect(pacingStatus(900, 1000).status).toBe('on_track');
    expect(pacingStatus(0, 0)).toEqual({ ratio: 1, status: 'on_track' });
    expect(pacingStatus(5, 0).status).toBe('over');
    expect(paceRatio(5, 0)).toBe(Infinity);
    expect(() => pacingStatus(1, 1, 1)).toThrow(RangeError);
    expect(() => paceRatio(-1, 1)).toThrow(RangeError);
  });
  it('配信の確率: 計画以下は 1、使いすぎは (1/比)^sharpness、下限あり', () => {
    expect(serveProbability(0.5)).toBe(1);
    expect(serveProbability(1)).toBe(1);
    expect(serveProbability(2, { sharpness: 1 })).toBe(0.5);
    expect(serveProbability(2)).toBe(0.0625); // 既定は 4 乗
    expect(serveProbability(1.1)).toBeCloseTo(0.683, 3);
    expect(serveProbability(4)).toBe(0.05); // 1/256 は下限 0.05 に
    expect(serveProbability(Infinity)).toBe(0.05);
    expect(serveProbability(Infinity, { minRate: 0 })).toBe(0);
    expect(serveProbability(100, { minRate: 0, sharpness: 1 })).toBe(0.01);
    expect(() => serveProbability(-1)).toThrow(RangeError);
    expect(() => serveProbability(NaN)).toThrow(RangeError);
    expect(() => serveProbability(2, { minRate: 2 })).toThrow(RangeError);
    expect(() => serveProbability(2, { sharpness: 0.5 })).toThrow(RangeError);
  });
});

describe('withinPace', () => {
  it('期待 + burst までは可、超えるなら不可', () => {
    expect(withinPace(100, 10, 100, 10)).toBe(true);
    expect(withinPace(100, 11, 100, 10)).toBe(false);
    expect(withinPace(0, 10, 0, 0)).toBe(false);
    expect(withinPace(0, 0, 0, 0)).toBe(true);
    expect(() => withinPace(-1, 1, 1, 1)).toThrow(RangeError);
    expect(() => withinPace(1, 1, NaN, 1)).toThrow(RangeError);
  });
});

describe('canSpend', () => {
  it('日予算ちょうどまでは可、超えるなら不可。超過の許容率', () => {
    expect(canSpend(99800, 200, 100000)).toBe(true);
    expect(canSpend(99800, 201, 100000)).toBe(false);
    expect(canSpend(100000, 1, 100000)).toBe(false);
    expect(canSpend(100000, 1, 100000, { overdeliveryPct: 1 })).toBe(true);
    expect(canSpend(101000, 1, 100000, { overdeliveryPct: 1 })).toBe(false);
    expect(() => canSpend(-1, 1, 1)).toThrow(RangeError);
    expect(() => canSpend(1, 1.5, 10)).toThrow(RangeError);
    expect(() => canSpend(1, 1, 10, { overdeliveryPct: 101 })).toThrow(RangeError);
  });
});

describe('dailyAllowance', () => {
  it('残りの予算を残り日数で均等に。使い残しは翌日以降へ回すが、1 日の上限は平均の 1.25 倍', () => {
    expect(dailyAllowance({ totalBudget: 300000, spentTotal: 0, daysLeft: 3, totalDays: 3 })).toBe(100000);
    expect(dailyAllowance({ totalBudget: 300000, spentTotal: 70000, daysLeft: 2, totalDays: 3 })).toBe(115000); // 230000 ÷ 2
    expect(dailyAllowance({ totalBudget: 300000, spentTotal: 0, daysLeft: 1, totalDays: 3 })).toBe(125000); // 残り全額でも上限 1.25 倍
    expect(dailyAllowance({ totalBudget: 300000, spentTotal: 0, daysLeft: 1, totalDays: 3, maxMultiple: 3 })).toBe(300000);
    expect(dailyAllowance({ totalBudget: 300000, spentTotal: 400000, daysLeft: 1, totalDays: 3 })).toBe(0);
    expect(() => dailyAllowance({ totalBudget: 1, spentTotal: 0, daysLeft: 0, totalDays: 3 })).toThrow(RangeError);
    expect(() => dailyAllowance({ totalBudget: 1, spentTotal: 0, daysLeft: 4, totalDays: 3 })).toThrow(RangeError);
    expect(() => dailyAllowance({ totalBudget: -1, spentTotal: 0, daysLeft: 1, totalDays: 3 })).toThrow(RangeError);
  });
});
