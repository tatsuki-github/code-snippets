import { bestCombination, evaluateCoupon, type Context, type Coupon } from './couponRules';

const t = Date.parse('2026-11-09T12:00:00+09:00'); // 月曜の昼
const ctx: Context = { now: t, store: '1F-カフェ', items: [{ sku: 'a', category: 'drink', price: 600, qty: 2 }, { sku: 'b', category: 'food', price: 1000, qty: 1 }], user: { segments: ['gold'], purchases: 3 }, usage: { userTotal: 0, userToday: 0, totalUsed: 10 } };
const lunch: Coupon = { id: 'lunch10', kind: 'percent', value: 10, maxDiscount: 150, windows: [{ days: [1, 2, 3, 4, 5], from: '11:00', to: '14:00' }], exclusiveGroup: 'pct' };
const gold: Coupon = { id: 'gold300', kind: 'fixed', value: 300, minSpend: 2000, segments: ['gold'] };
const first: Coupon = { id: 'first', kind: 'percent', value: 20, firstPurchaseOnly: true };
console.log(evaluateCoupon(lunch, ctx)); // 2,200 円 × 10% = 220 → 上限 150 円
console.log(evaluateCoupon(first, ctx).reasons); // ['not_first_purchase']
console.log(bestCombination([lunch, gold, first], ctx).picked); // lunch10 と gold300 は併用できる: 150 + 300
