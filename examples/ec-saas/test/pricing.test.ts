import { describe, expect, it } from 'vitest';
import { isRemote, priceOrder, PricingError, type Coupon, type PriceLine } from '../src/pricing';

const rule = { flat: 600, remoteExtra: 800, freeOver: 5000 };
const L = (sku: string, unitPrice: number, taxRate: 8 | 10, qty = 1): PriceLine => ({ sku, unitPrice, taxRate, qty });
const pct = (value: number, minSubtotal = 0): Coupon => ({ code: 'C', kind: 'percent', value, minSubtotal });
const fixed = (value: number, minSubtotal = 0): Coupon => ({ code: 'C', kind: 'fixed', value, minSubtotal });

describe('価格計算(税込価格・クーポン・送料)', () => {
  it('税込価格から税率ごとの税額を出す(請求全体で税率ごとに 1 回だけ端数処理)', () => {
    const p = priceOrder([L('A', 1080, 8, 3), L('B', 2200, 10)], { shipping: rule, prefecture: '熊本県' });
    expect([p.subtotal, p.discount, p.shipping, p.total]).toEqual([5440, 0, 0, 5440]); // 5,000 円以上で送料無料
    // 軽減 3,240 円(税込)→ 税 floor(3240×8/108)=240、標準 2,200 円 → 税 200
    expect(p.byRate).toEqual([{ rate: 10, subtotal: 2000, tax: 200, total: 2200 }, { rate: 8, subtotal: 3000, tax: 240, total: 3240 }]);
    expect(p.taxTotal).toBe(440);
  });
  it('送料: 通常・北海道/沖縄の加算・無料条件(割引後の金額で判定)。送料にも 10% の消費税', () => {
    const base = (pref: string, items = [L('A', 2000, 10)]) => priceOrder(items, { shipping: rule, prefecture: pref });
    expect(base('熊本県').shipping).toBe(600);
    expect(base('北海道').shipping).toBe(1400);
    expect(base('沖縄県').shipping).toBe(1400);
    expect(base('東京都').total).toBe(2600);
    expect(base('熊本県', [L('A', 5000, 10)]).shipping).toBe(0);
    expect(base('北海道', [L('A', 5000, 10)]).shipping).toBe(0); // 無料条件は地域に関わらず
    expect(priceOrder([L('A', 5000, 10)], { shipping: rule, prefecture: '熊本県', coupon: pct(10) }).shipping).toBe(600); // 割引後 4,500 円は条件未満
    expect(priceOrder([L('A', 1000, 10)], { shipping: { flat: 0, remoteExtra: 0, freeOver: null }, prefecture: '熊本県' }).total).toBe(1000);
    // 商品と送料は同じ 10% なので合算して 1 回だけ端数処理する: floor(2,600 × 10/110)=236(別々に出すと 181+54=235 になり請求書と合わない)
    expect(base('熊本県').taxTotal).toBe(236);
    expect(() => base('ふくおか')).not.toThrow(); // 都道府県の検証は注文側で行う(ここでは地域加算の判定のみ)
  });
  it('割り引き: 率は切り捨て、定額は商品代金を超えない', () => {
    const items = [L('A', 999, 10, 3)]; // 2,997
    expect(priceOrder(items, { shipping: rule, prefecture: '熊本県', coupon: pct(15) }).discount).toBe(449); // floor(449.55)
    expect(priceOrder(items, { shipping: rule, prefecture: '熊本県', coupon: fixed(500) }).discount).toBe(500);
    expect(priceOrder(items, { shipping: rule, prefecture: '熊本県', coupon: fixed(99_999) }).discount).toBe(2997);
    expect(priceOrder(items, { shipping: rule, prefecture: '熊本県', coupon: fixed(99_999) }).total).toBe(600); // 商品は 0 円、送料は残る
    expect(priceOrder(items, { shipping: rule, prefecture: '熊本県', coupon: pct(100) }).discount).toBe(2997);
  });
  it('割引は明細に比例して按分され、合計は割引額と必ず一致する(税率の違う商品が混ざっても税額が正しい)', () => {
    const items = [L('A', 1000, 8), L('B', 3000, 10), L('C', 777, 10)];
    const p = priceOrder(items, { shipping: rule, prefecture: '熊本県', coupon: fixed(1001) });
    expect(p.lines.reduce((s, l) => s + l.amount - l.discounted, 0)).toBe(1001);
    expect(p.lines.every((l) => l.discounted <= l.amount && l.discounted >= 0)).toBe(true);
    expect(p.total).toBe(1000 + 3000 + 777 - 1001 + 600);
    const sumTotals = p.byRate.reduce((s, r) => s + r.total, 0);
    expect(sumTotals).toBe(p.total); // 税率別の合計(送料を含む)と請求合計が一致
  });
  it('最低購入額の未満は拒否', () => {
    expect(() => priceOrder([L('A', 1000, 10)], { shipping: rule, prefecture: '熊本県', coupon: pct(10, 3000) })).toThrow(PricingError);
    expect(priceOrder([L('A', 3000, 10)], { shipping: rule, prefecture: '熊本県', coupon: pct(10, 3000) }).discount).toBe(300);
  });
  it('不正な入力を拒否する', () => {
    for (const bad of [[], [L('A', 0, 10)], [L('A', -1, 10)], [L('A', 1.5, 10)], [L('A', 100, 10, 0)], [L('A', 100, 10, 1.5)], [L('A', Number.MAX_SAFE_INTEGER, 10, 2)]]) {
      expect(() => priceOrder(bad, { shipping: rule, prefecture: '熊本県' })).toThrow();
    }
  });
  it('地域加算の判定は表記ゆれに強い', () => {
    expect([isRemote('北海道'), isRemote('沖縄県'), isRemote('熊本県'), isRemote('東京'), isRemote('')]).toEqual([true, true, false, false, false]);
    expect(isRemote('　沖縄県 ')).toBe(true);
  });
});
