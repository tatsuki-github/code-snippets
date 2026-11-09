import { describe, expect, it } from 'vitest';
import { accruedFee, applyPayment, lateDays, lateFee } from '../scripts/catalog/biz-library/arrears';

const R = { annualRate: 0.03 };

describe('arrears', () => {
  it('lateDays: 期限当日は 0、翌日は 1。猶予を超えたら期限の翌日から全部数える', () => {
    expect(lateDays('2026-10-31', '2026-10-31')).toBe(0);
    expect(lateDays('2026-10-31', '2026-11-01')).toBe(1);
    expect(lateDays('2026-10-31', '2026-10-20')).toBe(0);
    expect(lateDays('2026-10-31', '2026-11-05', 5)).toBe(0);
    expect(lateDays('2026-10-31', '2026-11-06', 5)).toBe(6);
    expect(() => lateDays('2026-02-30', '2026-03-01')).toThrow(RangeError);
  });
  it('lateFee: 元本 × 年率 × 日数 ÷ 365、切り捨て。0 や期限前は 0', () => {
    expect(lateFee(30000, '2026-10-31', '2026-11-30', R)).toBe(73); // 30000*.03*30/365 = 73.97
    expect(lateFee(30000, '2026-10-31', '2026-11-30', { ...R, rounding: 'ceil' })).toBe(74);
    expect(lateFee(30000, '2026-10-31', '2026-11-30', { ...R, rounding: 'round' })).toBe(74);
    expect(lateFee(0, '2026-10-31', '2026-11-30', R)).toBe(0);
    expect(lateFee(30000, '2026-10-31', '2026-10-31', R)).toBe(0);
    expect(lateFee(30000, '2026-10-31', '2026-11-30', { annualRate: 0 })).toBe(0);
  });
  it('lateFee: 閏年をまたぐと actual は年ごとに 365/366 で割る', () => {
    // 2027-12-31 期限、2028-12-31 入金: 2028 は 366 日、366 日遅れ = ちょうど 1 年分 = 年率どおり
    expect(lateFee(1_000_000, '2027-12-31', '2028-12-31', { ...R, basis: 'actual' })).toBe(30000);
    expect(lateFee(1_000_000, '2027-12-31', '2028-12-31', R)).toBe(30082); // 365 固定だと 366/365 倍
    // 年末をまたぐ: 2026-12-30 期限 → 2027-01-02 入金は 3 日(12/31, 1/1, 1/2)。365 日の年どうしで同じ
    expect(lateFee(1_000_000, '2026-12-30', '2027-01-02', { ...R, basis: 'actual' })).toBe(246);
  });
  it('lateFee: 不正な入力は例外', () => {
    expect(() => lateFee(-1, '2026-01-01', '2026-02-01', R)).toThrow(RangeError);
    expect(() => lateFee(1.5, '2026-01-01', '2026-02-01', R)).toThrow(RangeError);
    expect(() => lateFee(100, '2026-01-01', '2026-02-01', { annualRate: NaN })).toThrow(RangeError);
    expect(() => lateFee(100, '2026-01-01', '2026-02-01', { annualRate: 11 })).toThrow(RangeError);
    expect(() => lateFee(100, '2026-01-01', '2026-02-01', { ...R, graceDays: -1 })).toThrow(RangeError);
  });
  it('applyPayment: 古い債務から、費用 → 損害金 → 元本の順', () => {
    const debts = [
      { id: 'b', dueOn: '2026-10-31', principal: 20000 },
      { id: 'a', dueOn: '2026-09-30', principal: 20000, costs: 500 },
    ];
    const r = applyPayment(debts, { amount: 21000, paidOn: '2026-11-10' }, R);
    const a = r.settlements[0]!;
    expect(a.id).toBe('a');
    expect(a.feeAccrued).toBe(Math.floor((20000 * 0.03 * 41) / 365)); // 67
    expect(a).toMatchObject({ paidCosts: 500, paidFee: 67, paidPrincipal: 20000 });
    expect(r.settlements).toHaveLength(2);
    expect(r.applied + r.overpaid).toBe(21000);
  });
  it('applyPayment: 足りない入金は損害金で止まり、残りは持ち越す', () => {
    const r = applyPayment([{ id: 'a', dueOn: '2026-09-30', principal: 20000 }], { amount: 30, paidOn: '2026-11-10' }, R);
    expect(r.settlements[0]).toMatchObject({ paidFee: 30, paidPrincipal: 0, after: { principal: 20000, unpaidFee: 37, costs: 0 } });
    // 持ち越した状態から次の入金: 損害金は前回の入金日の翌日から(二重に数えない)
    const next = r.settlements[0]!.after;
    const r2 = applyPayment([{ id: 'a', dueOn: '2026-09-30', principal: next.principal, unpaidFee: next.unpaidFee, feeFrom: '2026-11-10' }], { amount: 100000, paidOn: '2026-11-20' }, R);
    expect(r2.settlements[0]!.feeAccrued).toBe(37 + Math.floor((20000 * 0.03 * 10) / 365)); // 37 + 16
    expect(r2.overpaid).toBe(100000 - 20000 - 53);
  });
  it('applyPayment: 余りは overpaid、期限前の債務にも充当(損害金 0)、id 重複・不正な金額は例外', () => {
    const debts = [{ id: 'a', dueOn: '2026-11-30', principal: 1000 }, { id: 'b', dueOn: '2026-10-31', principal: 1000 }];
    const r = applyPayment(debts, { amount: 5000, paidOn: '2026-11-10' }, R);
    expect(r.settlements.map((s) => s.id)).toEqual(['b', 'a']);
    expect(r.settlements[1]).toMatchObject({ feeAccrued: 0, paidPrincipal: 1000 });
    expect(r.overpaid).toBe(5000 - 2000 - r.settlements[0]!.paidFee);
    expect(() => applyPayment([debts[0]!, debts[0]!], { amount: 1, paidOn: '2026-11-10' }, R)).toThrow(RangeError);
    expect(() => applyPayment(debts, { amount: -1, paidOn: '2026-11-10' }, R)).toThrow(RangeError);
  });
  it('accruedFee: 持ち越し + 前回の計算日の翌日から。猶予は期限からの計算だけに使う', () => {
    expect(accruedFee({ id: 'a', dueOn: '2026-10-31', principal: 30000 }, '2026-11-30', R)).toBe(73);
    expect(accruedFee({ id: 'a', dueOn: '2026-10-31', principal: 30000 }, '2026-11-05', { ...R, graceDays: 5 })).toBe(0);
    expect(accruedFee({ id: 'a', dueOn: '2026-10-31', principal: 30000, unpaidFee: 10, feeFrom: '2026-11-20' }, '2026-11-30', { ...R, graceDays: 15 })).toBe(10 + Math.floor((30000 * 0.03 * 10) / 365));
    expect(accruedFee({ id: 'a', dueOn: '2026-10-31', principal: 30000, feeFrom: '2026-10-01' }, '2026-11-30', R)).toBe(73); // 期限より前の feeFrom は無視
  });
  it('applyPayment: 同じ期限は id 順で毎回同じ結果', () => {
    const d = [{ id: 'y', dueOn: '2026-10-31', principal: 100 }, { id: 'x', dueOn: '2026-10-31', principal: 100 }];
    const a = applyPayment(d, { amount: 100, paidOn: '2026-10-31' }, R);
    const b = applyPayment([...d].reverse(), { amount: 100, paidOn: '2026-10-31' }, R);
    expect(a).toEqual(b);
    expect(a.settlements[0]!.id).toBe('x');
  });
});
