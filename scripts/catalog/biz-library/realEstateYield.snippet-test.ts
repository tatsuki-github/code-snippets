import { describe, expect, it } from 'vitest';
import { analyze } from './realEstateYield';

describe('realEstateYield', () => {
  const p = { price: 50_000_000, acquisitionCosts: 3_000_000, annualRent: 3_600_000, annualExpenses: 600_000 };
  it('表面利回り 7.2%、実質利回り = (3,600,000 - 600,000) / 53,000,000 ≈ 5.66%', () => {
    const r = analyze(p);
    expect(r.grossYield).toBeCloseTo(0.072, 10);
    expect(r.noi).toBe(3_000_000);
    expect(r.netYield).toBeCloseTo(3_000_000 / 53_000_000, 10);
    expect(r.breakEvenOccupancy).toBeCloseTo(600_000 / 3_600_000, 10);
  });
  it('空室率 5% なら実効賃料 3,420,000、NOI 2,820,000', () => {
    const r = analyze({ ...p, vacancyRate: 0.05 });
    expect(r.effectiveRent).toBeCloseTo(3_420_000, 6);
    expect(r.noi).toBeCloseTo(2_820_000, 6);
  });
  it('借入なら: 自己資金 = 総額、CF = NOI', () => {
    const r = analyze(p);
    expect(r).toMatchObject({ equity: 53_000_000, cashFlow: 3_000_000, dscr: null, annualDebtService: 0 });
  });
  it('ローン 4,000 万円・年 1.5%・30 年 → 月額約 138,050 円、年間約 1,656,600 円（既知の値）', () => {
    const r = analyze({ ...p, loan: { amount: 40_000_000, annualRate: 0.015, years: 30 } });
    expect(r.annualDebtService / 12).toBeGreaterThan(138_000);
    expect(r.annualDebtService / 12).toBeLessThan(138_100);
    expect(r.equity).toBe(13_000_000);
    expect(r.dscr!).toBeCloseTo(3_000_000 / r.annualDebtService, 10);
    expect(r.cashFlow).toBeCloseTo(3_000_000 - r.annualDebtService, 6);
    expect(r.cashOnCash!).toBeCloseTo(r.cashFlow / 13_000_000, 10);
    expect(r.breakEvenOccupancyWithDebt!).toBeCloseTo((600_000 + r.annualDebtService) / 3_600_000, 10);
  });
  it('金利 0% は元本を期間で割る。全額借入で自己資金 0 なら CoC は null', () => {
    const r = analyze({ price: 12_000_000, annualRent: 1_200_000, loan: { amount: 12_000_000, annualRate: 0, years: 10 } });
    expect(r.annualDebtService).toBeCloseTo(1_200_000, 6);
    expect(r.cashOnCash).toBeNull();
    expect(r.dscr).toBeCloseTo(1, 10);
  });
  it('不正な入力は例外', () => {
    expect(() => analyze({ ...p, price: 0 })).toThrow(RangeError);
    expect(() => analyze({ ...p, vacancyRate: 1 })).toThrow(RangeError);
    expect(() => analyze({ ...p, loan: { amount: 99_999_999, annualRate: 0.01, years: 10 } })).toThrow(RangeError);
    expect(() => analyze({ ...p, loan: { amount: 1, annualRate: 0.01, years: 0 } })).toThrow(RangeError);
  });
});
