import { describe, expect, it } from 'vitest';
import { reconcileStripePayout } from './stripePayoutBalance';

const tx = (id: string, amount: number, fee: number, over = {}) => ({ id, currency: 'jpy', type: 'charge', amount, fee, net: amount - fee, ...over });
const payout = { amount: 1000, currency: 'jpy' };

describe('stripePayoutBalance', () => {
  it('取引の手数料引き後の合計が振込額と一致すれば matched', () => {
    expect(reconcileStripePayout(payout, [tx('a', 600, 20), tx('b', 450, 30)])).toEqual({ currency: 'jpy', count: 2, netMinor: '1000', differenceMinor: '0', matched: true });
  });
  it('払い戻し（負の金額）も含めて合計する', () => {
    expect(reconcileStripePayout({ amount: 500, currency: 'jpy' }, [tx('a', 700, 0), tx('r', -200, 0, { type: 'refund' })]).matched).toBe(true);
  });
  it('過不足は差額（振込額 − 取引の合計）で示す', () => {
    expect(reconcileStripePayout(payout, [tx('a', 600, 20)])).toMatchObject({ netMinor: '580', differenceMinor: '420', matched: false });
    expect(reconcileStripePayout({ amount: 100, currency: 'jpy' }, [tx('a', 150, 0)]).differenceMinor).toBe('-50');
  });
  it('取引が 0 件なら全額が差額', () => {
    expect(reconcileStripePayout(payout, [])).toMatchObject({ count: 0, netMinor: '0', differenceMinor: '1000', matched: false });
  });
  it('振込自体の取引・通貨違い・金額の不整合・ID 重複は拒否する', () => {
    expect(() => reconcileStripePayout(payout, [tx('p', 1, 0, { type: 'payout' })])).toThrow(TypeError);
    expect(() => reconcileStripePayout(payout, [tx('a', 1, 0, { currency: 'usd' })])).toThrow(TypeError);
    expect(() => reconcileStripePayout(payout, [tx('a', 100, 10, { net: 95 })])).toThrow(TypeError);
    expect(() => reconcileStripePayout(payout, [tx('a', 1, 0), tx('a', 2, 0)])).toThrow(TypeError);
    expect(() => reconcileStripePayout(payout, [tx('a', 1.5, 0, { net: 1.5 })])).toThrow(TypeError);
  });
  it('不正な振込（0 円・通貨コードの形式違い）は拒否する', () => {
    expect(() => reconcileStripePayout({ amount: 0, currency: 'jpy' }, [])).toThrow(TypeError);
    expect(() => reconcileStripePayout({ amount: 1, currency: 'JPY' }, [])).toThrow(TypeError);
  });
});
