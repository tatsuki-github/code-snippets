import { describe, expect, it } from 'vitest';
import { WithholdingError, bonusWithholding, monthlyWithholding, taxableBase, type BonusRow, type MonthlyRow } from './withholdingTax';

const monthly: MonthlyRow[] = [
  { from: 0, to: 100_000, tax: [0, 0, 0, 0, 0, 0, 0, 0] },
  { from: 100_000, to: 300_000, tax: [3_000, 2_000, 1_000, 0, 0, 0, 0, 0] },
  { from: 300_000, to: null, tax: [9_000, 8_000, 7_000, 6_000, 5_000, 4_000, 3_000, 2_000] },
];
const bonus: BonusRow[] = [{ from: 0, to: 300_000, rates: [2.042, 0, 0, 0, 0, 0, 0, 0] }, { from: 300_000, to: null, rates: [4.084, 2.042, 0, 0, 0, 0, 0, 0] }];
const opt = { perExtraDependent: 1_610 };

describe('withholdingTax', () => {
  it('税額表を引く金額 = 総支給額 − 社会保険料等 − 非課税の通勤手当等', () => {
    expect(taxableBase({ gross: 330_000, socialInsurance: 48_000, nonTaxable: 10_000 })).toBe(272_000);
    expect(taxableBase({ gross: 100, socialInsurance: 100 })).toBe(0);
    expect(() => taxableBase({ gross: 100, socialInsurance: 101 })).toThrow('超えています');
    expect(() => taxableBase({ gross: -1, socialInsurance: 0 })).toThrow(WithholdingError);
  });
  it('月額表: 該当する行を、扶養親族等の数で引く。行の境界は「以上・未満」', () => {
    expect(monthlyWithholding(monthly, 99_999, 0, opt)).toBe(0);
    expect(monthlyWithholding(monthly, 100_000, 0, opt)).toBe(3_000);
    expect(monthlyWithholding(monthly, 272_000, 1, opt)).toBe(2_000);
    expect(monthlyWithholding(monthly, 299_999, 3, opt)).toBe(0);
    expect(monthlyWithholding(monthly, 300_000, 7, opt)).toBe(2_000);
    expect(monthlyWithholding(monthly, 9_999_999, 0, opt)).toBe(9_000);
  });
  it('扶養親族等が 7 人を超える場合は、7 人の税額から 1 人ごとに所定額を引く（0 円未満にはしない）', () => {
    expect(monthlyWithholding(monthly, 300_000, 8, opt)).toBe(2_000 - 1_610);
    expect(monthlyWithholding(monthly, 300_000, 9, opt)).toBe(0);
    expect(monthlyWithholding(monthly, 300_000, 20, opt)).toBe(0);
  });
  it('賞与: 前月の給与から算出率を引き、賞与（社会保険料等控除後）× 率 を 1 円未満切り捨て', () => {
    expect(bonusWithholding(bonus, 272_000, 0, 500_000)).toEqual({ rate: 2.042, tax: 10_210 });
    expect(bonusWithholding(bonus, 400_000, 0, 500_000)).toEqual({ rate: 4.084, tax: 20_420 });
    expect(bonusWithholding(bonus, 400_000, 0, 333_333)).toEqual({ rate: 4.084, tax: 13_613 }); // 13,613.3… → 切り捨て
    expect(bonusWithholding(bonus, 400_000, 1, 500_000).tax).toBe(10_210);
  });
  it('賞与: 率が 0 の区分は税額 0。扶養親族等が 8 人以上なら 7 人の率を使う', () => {
    expect(bonusWithholding(bonus, 272_000, 1, 500_000)).toEqual({ rate: 0, tax: 0 });
    expect(bonusWithholding(bonus, 400_000, 15, 500_000).rate).toBe(0);
  });
  it('表の不備（空・隙間・最後に上限・値の個数・負の税額）は拒否する', () => {
    expect(() => monthlyWithholding([], 1, 0, opt)).toThrow('空');
    expect(() => monthlyWithholding([monthly[0]!, { ...monthly[1]!, from: 100_001 }, monthly[2]!], 1, 0, opt)).toThrow('連続していません');
    expect(() => monthlyWithholding([monthly[0]!, monthly[1]!], 1, 0, opt)).toThrow('範囲が不正');
    expect(() => monthlyWithholding([{ from: 0, to: null, tax: [1, 2] }], 1, 0, opt)).toThrow('8 個');
    expect(() => monthlyWithholding([{ from: 0, to: null, tax: [-1, 0, 0, 0, 0, 0, 0, 0] }], 1, 0, opt)).toThrow('税額は 0 以上');
    expect(() => monthlyWithholding([{ from: 10, to: null, tax: [0, 0, 0, 0, 0, 0, 0, 0] }], 1, 0, opt)).toThrow('該当する行がありません');
  });
  it('不正な入力（負・小数の金額や人数、率の桁数）は拒否する', () => {
    expect(() => monthlyWithholding(monthly, -1, 0, opt)).toThrow(WithholdingError);
    expect(() => monthlyWithholding(monthly, 1, -1, opt)).toThrow(WithholdingError);
    expect(() => monthlyWithholding(monthly, 1, 1.5, opt)).toThrow(WithholdingError);
    expect(() => bonusWithholding([{ from: 0, to: null, rates: [2.0421, 0, 0, 0, 0, 0, 0, 0] }], 1, 0, 1)).toThrow('小数 3 桁');
    expect(() => bonusWithholding(bonus, 1.5, 0, 1)).toThrow(WithholdingError);
  });
});
