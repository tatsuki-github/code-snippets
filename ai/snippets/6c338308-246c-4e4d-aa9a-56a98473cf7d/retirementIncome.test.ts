import { describe, expect, it } from 'vitest';
import { INCOME_TAX_BRACKETS, RetirementIncomeError, incomeTax, retirementDeduction, retirementTaxableIncome, serviceYears } from './retirementIncome';

describe('retirementIncome', () => {
  it('勤続年数: 入社日から退職日までを含めて数え、1 年未満の端数は切り上げる', () => {
    expect(serviceYears('2020-04-01', '2026-03-31')).toBe(6);
    expect(serviceYears('2020-04-01', '2026-04-01')).toBe(7);
    expect(serviceYears('2025-04-01', '2025-04-02')).toBe(1);
    expect(serviceYears('2000-04-01', '2026-03-31')).toBe(26);
  });
  it('勤続年数: 閏日・年またぎ・日付の誤りを扱う', () => {
    expect(serviceYears('2020-02-29', '2021-02-27')).toBe(1);
    expect(serviceYears('2020-02-29', '2021-03-01')).toBe(2);
    expect(() => serviceYears('2026-04-01', '2026-03-31')).toThrow(RetirementIncomeError);
    expect(() => serviceYears('2026-02-30', '2026-03-31')).toThrow('存在しない日付');
    expect(() => serviceYears('2026/04/01', '2026-05-01')).toThrow(RetirementIncomeError);
  });
  it('退職所得控除: 20 年以下は 40 万円 × 年数（最低 80 万円）、20 年超は 800 万円 + 70 万円 × 超過年数', () => {
    expect(retirementDeduction(1)).toBe(800_000);
    expect(retirementDeduction(2)).toBe(800_000);
    expect(retirementDeduction(3)).toBe(1_200_000);
    expect(retirementDeduction(20)).toBe(8_000_000);
    expect(retirementDeduction(21)).toBe(8_700_000);
    expect(retirementDeduction(30)).toBe(15_000_000);
  });
  it('障害退職は控除が 100 万円増える。年数が不正なら拒否', () => {
    expect(retirementDeduction(10, { disability: true })).toBe(5_000_000);
    expect(() => retirementDeduction(0)).toThrow(RetirementIncomeError);
    expect(() => retirementDeduction(2.5)).toThrow(RetirementIncomeError);
  });
  it('退職所得: （収入 − 控除）の 2 分の 1、1,000 円未満切り捨て', () => {
    expect(retirementTaxableIncome(20_000_000, { years: 30 })).toEqual({ deduction: 15_000_000, difference: 5_000_000, taxableIncome: 2_500_000, halved: true });
    expect(retirementTaxableIncome(15_001_001, { years: 30 }).taxableIncome).toBe(0); // 差額 1,001 → 半分 500 → 1,000 円未満切り捨てで 0
    expect(retirementTaxableIncome(15_003_001, { years: 30 }).taxableIncome).toBe(1_000);
  });
  it('収入が控除以下なら課税なし', () => {
    expect(retirementTaxableIncome(10_000_000, { years: 30 }).taxableIncome).toBe(0);
    expect(retirementTaxableIncome(0, { years: 5 }).difference).toBe(0);
  });
  it('勤続 5 年以下の一般従業員: 差額 300 万円以下は 2 分の 1、超える分は 2 分の 1 なし（差額 − 150 万円）', () => {
    expect(retirementTaxableIncome(3_000_000, { years: 3 })).toMatchObject({ difference: 1_800_000, taxableIncome: 900_000, halved: true });
    expect(retirementTaxableIncome(10_000_000, { years: 3 })).toMatchObject({ difference: 8_800_000, taxableIncome: 7_300_000, halved: false });
    expect(retirementTaxableIncome(4_200_000, { years: 3 }).taxableIncome).toBe(1_500_000); // 差額ちょうど 300 万円
    expect(retirementTaxableIncome(4_200_001, { years: 3 }).taxableIncome).toBe(1_500_000); // 3,000,001 − 1,500,000 = 1,500,001 → 1,000 円未満切り捨て
  });
  it('勤続 5 年以下の役員等（特定役員退職手当等）は 2 分の 1 を適用しない。6 年以上なら役員でも 2 分の 1', () => {
    expect(retirementTaxableIncome(10_000_000, { years: 3, executive: true })).toMatchObject({ taxableIncome: 8_800_000, halved: false });
    expect(retirementTaxableIncome(30_000_000, { years: 6, executive: true }).halved).toBe(true);
  });
  it('所得税: 速算表と復興特別所得税 2.1%（1 円未満切り捨て）', () => {
    expect(incomeTax(1_000_000)).toEqual({ base: 50_000, surtax: 1_050, total: 51_050 });
    expect(incomeTax(2_500_000)).toEqual({ base: 152_500, surtax: 3_202, total: 155_702 });
    expect(incomeTax(7_000_000)).toEqual({ base: 974_000, surtax: 20_454, total: 994_454 }); // 695 万円を超えるので 23% 区分
    expect(incomeTax(0).total).toBe(0);
  });
  it('速算表の区分の境界（以下）と最高区分', () => {
    expect(incomeTax(1_950_000).base).toBe(97_500);
    expect(incomeTax(1_951_000).base).toBe(97_600); // 10% − 97,500
    expect(incomeTax(50_000_000).base).toBe(17_704_000);
    expect(INCOME_TAX_BRACKETS.at(-1)!.upTo).toBeNull();
  });
  it('速算表・復興税率を差し替えられる。不正な入力は拒否', () => {
    expect(incomeTax(1_000_000, { brackets: [{ upTo: null, rate: 0.1, deduct: 0 }], reconstructionPermille: 0 })).toEqual({ base: 100_000, surtax: 0, total: 100_000 });
    expect(() => incomeTax(-1)).toThrow(RetirementIncomeError);
    expect(() => incomeTax(1_000_000, { reconstructionPermille: -1 })).toThrow(RetirementIncomeError);
    expect(() => retirementTaxableIncome(1.5, { years: 3 })).toThrow(RetirementIncomeError);
  });
});
