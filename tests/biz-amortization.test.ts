import { describe, expect, it } from 'vitest';
import { apr, buildSchedule, monthlyPayment, revolvingSchedule } from '../scripts/catalog/biz-library/amortization';

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
describe('amortization', () => {
  it('元利均等: 毎回ほぼ同じ額、元本の合計が借入額、最終回で残高 0', () => {
    const rows = buildSchedule({ principal: 1_000_000, annualRate: 0.036, months: 12 });
    expect(rows).toHaveLength(12);
    expect(rows[0]).toMatchObject({ no: 1, interest: 3000 });
    expect(sum(rows.map((r) => r.principal))).toBe(1_000_000);
    expect(rows[11]!.balance).toBe(0);
    const pay = Math.ceil(monthlyPayment(1_000_000, 0.036, 12) - 1e-9);
    expect(rows.slice(0, 11).every((r) => r.payment === pay)).toBe(true);
    expect(Math.abs(rows[11]!.payment - pay)).toBeLessThan(15); // 最終回は端数の調整だけ
  });
  it('金利 0 は元金をほぼ等分(毎回は切り上げ、最終回で調整)', () => {
    const rows = buildSchedule({ principal: 100_000, annualRate: 0, months: 3 });
    expect(rows.map((r) => r.payment)).toEqual([33334, 33334, 33332]);
    expect(sum(rows.map((r) => r.interest))).toBe(0);
  });
  it('元金均等: 元金が一定で利息が減っていく', () => {
    const rows = buildSchedule({ principal: 120_000, annualRate: 0.12, months: 6, method: 'principal' });
    expect(rows.slice(0, 5).every((r) => r.principal === 20000)).toBe(true);
    expect(rows.map((r) => r.interest)).toEqual([1200, 1000, 800, 600, 400, 200]);
    expect(rows[5]!.balance).toBe(0);
  });
  it('残価(最終回に据え置く額)つき: 途中の支払いが減り、最終回に残価が乗る', () => {
    const plain = buildSchedule({ principal: 2_000_000, annualRate: 0.03, months: 36 });
    const bal = buildSchedule({ principal: 2_000_000, annualRate: 0.03, months: 36, balloon: 800_000 });
    expect(bal[0]!.payment).toBeLessThan(plain[0]!.payment);
    expect(bal[34]!.balance).toBeGreaterThanOrEqual(800_000 - 1);
    expect(bal[35]!.principal).toBeGreaterThanOrEqual(800_000);
    expect(bal[35]!.balance).toBe(0);
  });
  it('端数処理: 切り捨て・四捨五入・切り上げで利息が変わる', () => {
    const r = (rounding: 'floor' | 'round' | 'ceil') => buildSchedule({ principal: 100_001, annualRate: 0.1, months: 2, rounding })[0]!.interest;
    expect([r('floor'), r('round'), r('ceil')]).toEqual([833, 833, 834]); // 833.3417
  });
  it('定額リボ: 手数料は残高にかかり、最終回は残りだけ。支払額が手数料以下なら例外', () => {
    const rows = revolvingSchedule({ balance: 100_000, annualRate: 0.15, payment: 10_000 });
    expect(rows[0]).toMatchObject({ interest: 1250, principal: 8750, balance: 91250 });
    expect(rows[rows.length - 1]!.balance).toBe(0);
    expect(rows[rows.length - 1]!.payment).toBeLessThanOrEqual(10_000);
    expect(sum(rows.map((r) => r.principal))).toBe(100_000);
    expect(() => revolvingSchedule({ balance: 100_000, annualRate: 0.15, payment: 1250 })).toThrow('payment must exceed');
    expect(() => revolvingSchedule({ balance: 100_000, annualRate: 0.15, payment: 1300, maxMonths: 12 })).toThrow('maxMonths');
  });
  it('実質年率: 手数料を先に引かない通常のローンは名目の年率に近い。手数料を先に引くと高くなる', () => {
    const rows = buildSchedule({ principal: 120_000, annualRate: 0.135, months: 12 });
    expect(apr(120_000, rows.map((r) => r.payment))).toBeCloseTo(0.135, 3);
    expect(apr(114_000, rows.map((r) => r.payment))).toBeGreaterThan(0.135);
    expect(() => apr(1000, [500])).toThrow(RangeError);
    expect(apr(1200, Array.from({ length: 12 }, () => 100))).toBeCloseTo(0, 6);
  });
  it('異常系', () => {
    expect(() => buildSchedule({ principal: 0, annualRate: 0.1, months: 12 })).toThrow(RangeError);
    expect(() => buildSchedule({ principal: 1000, annualRate: -0.1, months: 12 })).toThrow(RangeError);
    expect(() => buildSchedule({ principal: 1000, annualRate: 0.1, months: 0 })).toThrow(RangeError);
    expect(() => buildSchedule({ principal: 1000, annualRate: 0.1, months: 3, balloon: 2000 })).toThrow(RangeError);
    expect(() => buildSchedule({ principal: 1.5, annualRate: 0.1, months: 3 })).toThrow(RangeError);
  });
});
