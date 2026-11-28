import { describe, expect, it } from 'vitest';
import { SimplifiedTaxError, isTwentyPercentAvailable, simplifiedTax, twentyPercentSpecial } from './simplifiedTax';

const s = (category: 1 | 2 | 3 | 4 | 5 | 6, amount: number, taxRate: 10 | 8 = 10) => ({ category, taxRate, amount });

describe('simplifiedTax', () => {
  it('第 5 種 1,000 万円: 国税 780,000 - 控除 390,000 = 390,000、地方 = 390,000×22/78 = 110,000', () => {
    const r = simplifiedTax([s(5, 10_000_000)]);
    expect(r).toMatchObject({ salesTax: 780_000, deduction: 390_000, payableNational: 390_000, local: 110_000, total: 500_000 });
  });
  it('2 割特例: 780,000 × 20% = 156,000、地方 = 156,000×22/78 = 44,000（100 円未満切り捨て）', () => {
    expect(twentyPercentSpecial([s(5, 10_000_000)])).toMatchObject({ payableNational: 156_000, local: 44_000, total: 200_000 });
  });
  it('課税標準額は 1,000 円未満切り捨て。納付額は 100 円未満切り捨て', () => {
    // 1,234,567 → 課税標準 1,234,000 → 国税 96,252。第 4 種 60% → 控除 57,751(切り捨て) → 96,252 - 57,751 = 38,501 → 38,500
    const r = simplifiedTax([s(4, 1_234_567)]);
    expect(r.salesTax).toBe(96_252);
    expect(r.payableNational).toBe(38_500);
    expect(r.local).toBe(Math.floor(Math.floor((38_500 * 22) / 78) / 100) * 100);
  });
  it('複数の事業は原則で按分。1 種類が 75% 未満なら特例の候補は出ない', () => {
    // 第 1 種 5,000,000（62.5%）+ 第 5 種 3,000,000：国税 390,000 / 234,000 → 控除 351,000 + 117,000 = 468,000 → 624,000 - 468,000 = 156,000
    const r = simplifiedTax([s(1, 5_000_000), s(5, 3_000_000)]);
    expect(r.salesTax).toBe(624_000);
    expect(r.alternatives).toHaveLength(1);
    expect(r.payableNational).toBe(156_000);
  });
  it('75% 以上の種類があれば、全体にその率を使う特例も比べて有利な方を採る', () => {
    // 第 2 種 8,000,000 + 第 5 種 1,000,000（88.9%）。原則: 624,000×0.8 + 78,000×0.5 = 538,200 → 納付 163,800
    // 特例: 702,000 × 0.8 = 561,600 → 納付 140,400
    const r = simplifiedTax([s(2, 8_000_000), s(5, 1_000_000)]);
    expect(r.alternatives).toHaveLength(2);
    expect(r.alternatives[0]!.payableNational).toBe(163_800);
    expect(r.alternatives[1]!.payableNational).toBe(140_400);
    expect(r.payableNational).toBe(140_400);
    expect(r.method).toContain('75%');
  });
  it('軽減税率 8% は国税 6.24%。標準と軽減の混在は税率ごとに課税標準額を切り捨てる', () => {
    const r = simplifiedTax([s(2, 5_000_000, 8)]);
    expect(r.salesTax).toBe(312_000); // 5,000,000 × 6.24%
    const mix = simplifiedTax([s(2, 1_999_999, 8), s(2, 1_000_999, 10)]);
    expect(mix.salesTax).toBe(Math.floor(1_999_000 * 0.0624) + Math.floor(1_000_000 * 0.078));
  });
  it('売上 0 なら納付 0。マイナスなどは例外', () => {
    expect(simplifiedTax([s(5, 0)]).total).toBe(0);
    expect(simplifiedTax([]).total).toBe(0);
    expect(() => simplifiedTax([s(5, -1)])).toThrow(SimplifiedTaxError);
    expect(() => simplifiedTax([{ category: 7 as 1, taxRate: 10, amount: 1 }])).toThrow(SimplifiedTaxError);
    expect(() => simplifiedTax([{ category: 1, taxRate: 5 as 10, amount: 1 }])).toThrow(SimplifiedTaxError);
  });
  it('2 割特例の適用期間: 課税期間の初日が 2023-10-01〜2026-09-30', () => {
    expect(isTwentyPercentAvailable('2023-10-01')).toBe(true);
    expect(isTwentyPercentAvailable('2026-09-30')).toBe(true);
    expect(isTwentyPercentAvailable('2023-09-30')).toBe(false);
    expect(isTwentyPercentAvailable('2026-10-01')).toBe(false);
  });
});
