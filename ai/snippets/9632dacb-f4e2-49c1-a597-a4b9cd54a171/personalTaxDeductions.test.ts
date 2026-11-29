import { describe, expect, it } from 'vitest';
import { DeductionError, furusatoLimit, medicalDeduction, selfMedicationDeduction } from './personalTaxDeductions';

describe('personalTaxDeductions', () => {
  it('医療費控除: 支払 − 補填 − min(10 万円, 所得の 5%)', () => {
    expect(medicalDeduction({ paid: 300_000, reimbursed: 50_000, totalIncome: 4_000_000 })).toBe(150_000);
    expect(medicalDeduction({ paid: 300_000, totalIncome: 1_000_000 })).toBe(250_000); // 所得の 5% = 5 万円のほうが小さい
    expect(medicalDeduction({ paid: 300_000, totalIncome: 2_000_000 })).toBe(200_000); // 5% = 10 万円ちょうど
  });
  it('医療費控除: 上限 200 万円。足りなければ 0（マイナスにしない）', () => {
    expect(medicalDeduction({ paid: 3_000_000, totalIncome: 10_000_000 })).toBe(2_000_000);
    expect(medicalDeduction({ paid: 100_000, totalIncome: 4_000_000 })).toBe(0);
    expect(medicalDeduction({ paid: 100_000, reimbursed: 300_000, totalIncome: 4_000_000 })).toBe(0);
    expect(medicalDeduction({ paid: 0, totalIncome: 0 })).toBe(0);
  });
  it('所得の 5% は 1 円未満切り捨て', () => {
    expect(medicalDeduction({ paid: 100_000, totalIncome: 1_999_999 })).toBe(100_000 - 99_999);
  });
  it('セルフメディケーション税制: 購入額 − 補填 − 1.2 万円、上限 8.8 万円', () => {
    expect(selfMedicationDeduction({ purchased: 50_000 })).toBe(38_000);
    expect(selfMedicationDeduction({ purchased: 200_000 })).toBe(88_000);
    expect(selfMedicationDeduction({ purchased: 12_000 })).toBe(0);
    expect(selfMedicationDeduction({ purchased: 50_000, reimbursed: 20_000 })).toBe(18_000);
  });
  it('ふるさと納税の上限額の目安: 住民税所得割額 × 20% ÷ (90% − 限界税率 × 1.021) + 2,000 円', () => {
    expect(furusatoLimit({ residentTaxIncomePortion: 200_000, marginalIncomeTaxPercent: 10 })).toBe(52_131);
    expect(furusatoLimit({ residentTaxIncomePortion: 0, marginalIncomeTaxPercent: 5 })).toBe(2_000);
  });
  it('限界税率が高いほど、同じ住民税でも上限額は大きくなる', () => {
    const at = (p: 5 | 10 | 20 | 23 | 33 | 40 | 45) => furusatoLimit({ residentTaxIncomePortion: 500_000, marginalIncomeTaxPercent: p });
    expect(at(5)).toBeLessThan(at(10));
    expect(at(20)).toBeLessThan(at(33));
    expect(at(33)).toBeLessThan(at(45));
  });
  it('不正な入力（負・小数の金額、対応しない税率）は拒否する', () => {
    expect(() => medicalDeduction({ paid: -1, totalIncome: 0 })).toThrow(DeductionError);
    expect(() => medicalDeduction({ paid: 1.5, totalIncome: 0 })).toThrow(DeductionError);
    expect(() => selfMedicationDeduction({ purchased: -1 })).toThrow(DeductionError);
    expect(() => furusatoLimit({ residentTaxIncomePortion: 1, marginalIncomeTaxPercent: 7 as never })).toThrow('限界税率');
  });
});
