import { describe, expect, it } from 'vitest';
import { BillingError, billThisTime, initialState, releaseRetainage } from './progressBilling';

const c = { contractAmount: 10_000_000, retainageRate: 0.05, advancePayment: 2_000_000 };

describe('progressBilling', () => {
  it('1 回目 30%: 出来高 3,000,000 - 保留金 150,000 - 前払金精算 600,000 = 2,250,000、税 225,000、請求 2,475,000', () => {
    const r = billThisTime(c, initialState, 0.3);
    expect(r).toMatchObject({ gross: 3_000_000, retainage: 150_000, advanceSettlement: 600_000, taxable: 2_250_000, tax: 225_000, total: 2_475_000 });
    expect(r.progressThisTime).toBeCloseTo(0.3, 12);
  });
  it('2 回目 累計 75%: 累計との差で出す（出来高 4,500,000・保留 225,000・前払金 900,000 → 3,375,000）', () => {
    const m1 = billThisTime(c, initialState, 0.3);
    const m2 = billThisTime(c, m1.state, 0.75);
    expect(m2).toMatchObject({ gross: 4_500_000, retainage: 225_000, advanceSettlement: 900_000, taxable: 3_375_000, tax: 337_500 });
  });
  it('100% までの合計: 出来高 = 契約金額、保留金 = 5%、前払金は全額精算（端数が漏れない）', () => {
    let s = initialState, gross = 0, ret = 0, adv = 0;
    for (const p of [0.123, 0.4567, 0.789, 1]) {
      const r = billThisTime({ contractAmount: 9_999_999, retainageRate: 0.1, advancePayment: 1_234_567 }, s, p);
      s = r.state; gross += r.gross; ret += r.retainage; adv += r.advanceSettlement;
    }
    expect(gross).toBe(9_999_999);
    expect(ret).toBe(Math.floor(9_999_999 * 0.1));
    expect(adv).toBe(1_234_567);
  });
  it('保留金の解放: 累計の保留金の全額を請求し、状態から消す', () => {
    const m = billThisTime(c, initialState, 1);
    const rel = releaseRetainage(m.state);
    expect(rel).toMatchObject({ taxable: 500_000, tax: 50_000, total: 550_000 });
    expect(rel.state.cumulativeRetainage).toBe(0);
  });
  it('保留金・前払金なしなら出来高そのまま。同じ進捗率の再請求は 0 円', () => {
    const plain = { contractAmount: 1_000_000 };
    const a = billThisTime(plain, initialState, 0.5);
    expect([a.gross, a.taxable, a.total]).toEqual([500_000, 500_000, 550_000]);
    expect(billThisTime(plain, a.state, 0.5).total).toBe(0);
  });
  it('進捗率が下がる・範囲外・不正な契約は例外', () => {
    const a = billThisTime(c, initialState, 0.5);
    expect(() => billThisTime(c, a.state, 0.4)).toThrow(BillingError);
    expect(() => billThisTime(c, initialState, 1.1)).toThrow(BillingError);
    expect(() => billThisTime({ contractAmount: 0 }, initialState, 0.1)).toThrow(BillingError);
    expect(() => billThisTime({ contractAmount: 100, retainageRate: 1 }, initialState, 0.1)).toThrow(BillingError);
    expect(() => billThisTime({ contractAmount: 100, advancePayment: 101 }, initialState, 0.1)).toThrow(BillingError);
  });
});
