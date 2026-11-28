import { describe, expect, it } from 'vitest';
import { arr, csat, ltv, mrrMovement, nps, paybackMonths } from './saasMetrics';

describe('saasMetrics', () => {
  const prev = { a: 10000, b: 20000, c: 5000, e: 4000 };
  const curr = { a: 15000, b: 0, d: 8000, e: 3000, f: 2000 };
  it('MRR の動き: 新規 8,000+2,000、拡大 5,000、縮小 1,000、解約 25,000。検算が合う', () => {
    const m = mrrMovement(prev, curr);
    expect(m).toMatchObject({ start: 39000, end: 28000, new: 10000, expansion: 5000, contraction: 1000, churn: 25000, reactivation: 0 });
    expect(m.start + m.new + m.reactivation + m.expansion - m.contraction - m.churn).toBe(m.end);
  });
  it('NRR = (39,000 + 5,000 - 1,000 - 25,000) / 39,000、GRR は拡大を除く', () => {
    const m = mrrMovement(prev, curr);
    expect(m.nrr).toBeCloseTo(18000 / 39000, 10);
    expect(m.grr).toBeCloseTo(13000 / 39000, 10);
    expect(m.logoChurnRate).toBeCloseTo(2 / 4, 10); // b と c
  });
  it('再開（過去に契約があった顧客の復帰）は新規と分ける', () => {
    const m = mrrMovement({ a: 100 }, { a: 100, z: 50 }, new Set(['z']));
    expect(m).toMatchObject({ new: 0, reactivation: 50 });
  });
  it('開始 MRR が 0 なら維持率は null。全員が同額なら動きなし', () => {
    expect(mrrMovement({}, { a: 1 })).toMatchObject({ nrr: null, grr: null, logoChurnRate: null, new: 1 });
    expect(mrrMovement({ a: 5 }, { a: 5 })).toMatchObject({ expansion: 0, contraction: 0, churn: 0, nrr: 1, grr: 1 });
  });
  it('ARR・LTV・回収期間', () => {
    expect(arr(1000)).toBe(12000);
    expect(ltv({ arpa: 10000, grossMargin: 0.8, monthlyChurn: 0.02 })).toBeCloseTo(400000, 6);
    expect(ltv({ arpa: 10000, grossMargin: 0.8, monthlyChurn: 0 })).toBeNull();
    expect(() => ltv({ arpa: 1, grossMargin: 1.5, monthlyChurn: 0.1 })).toThrow(RangeError);
    expect(paybackMonths(80000, 10000, 0.8)).toBe(10);
    expect(paybackMonths(1, 0, 0.8)).toBeNull();
  });
  it('NPS: 推奨 9–10、批判 0–6。[10,9,8,6,3] は (2-2)/5 = 0。全員推奨で 100', () => {
    expect(nps([10, 9, 8, 6, 3])).toEqual({ score: 0, promoters: 2, passives: 1, detractors: 2 });
    expect(nps([10, 10]).score).toBe(100);
    expect(nps([0, 6]).score).toBe(-100);
    expect(() => nps([])).toThrow(RangeError);
    expect(() => nps([11])).toThrow(RangeError);
    expect(() => nps([5.5])).toThrow(RangeError);
  });
  it('CSAT: 4 以上が満足', () => {
    expect(csat([5, 4, 3, 2, 5])).toBe(0.6);
    expect(csat([5, 4, 3], 5)).toBeCloseTo(1 / 3, 10);
    expect(() => csat([0])).toThrow(RangeError);
  });
});
