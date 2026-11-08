import { allocate, money } from './lib/money';
import { summarizeInvoice, type RateSummary, type TaxRate } from './lib/jpTax';
import { prefectureCode } from './lib/geo';

/** 価格計算(純粋関数)。EC の価格は税込表示。クーポンは明細に按分してから税率ごとの税額を出し、送料(10%)を加えて合計する。 */
export type PriceLine = { sku: string; unitPrice: number; taxRate: 8 | 10; qty: number };
export type Coupon = { code: string; kind: 'percent' | 'fixed'; value: number; minSubtotal: number };
export type ShippingRule = { flat: number; remoteExtra: number; freeOver: number | null };
export type Priced = {
  lines: (PriceLine & { amount: number; discounted: number })[];
  subtotal: number; discount: number; shipping: number; total: number; taxTotal: number; byRate: RateSummary[];
};
export class PricingError extends Error {
  constructor(public readonly code: 'coupon_min_subtotal' | 'invalid', message: string) {
    super(message);
    this.name = 'PricingError';
  }
}
/** 送料が加算される地域(北海道・沖縄県)。離島などの扱いは契約で決める。 */
export const REMOTE_PREFECTURES = ['北海道', '沖縄県'] as const;
export const isRemote = (prefecture: string) => prefectureCode(prefecture) !== null && (REMOTE_PREFECTURES as readonly string[]).includes(prefecture.normalize('NFKC').trim());

export function priceOrder(lines: readonly PriceLine[], opts: { coupon?: Coupon | null; shipping: ShippingRule; prefecture: string }): Priced {
  if (lines.length === 0) throw new PricingError('invalid', '商品がありません');
  const amounts = lines.map((l) => {
    if (!Number.isSafeInteger(l.unitPrice) || l.unitPrice <= 0 || !Number.isInteger(l.qty) || l.qty <= 0) throw new PricingError('invalid', '単価と数量は正の整数です');
    return l.unitPrice * l.qty;
  });
  const subtotal = amounts.reduce((a, b) => a + b, 0);
  let discount = 0;
  const c = opts.coupon;
  if (c) {
    if (subtotal < c.minSubtotal) throw new PricingError('coupon_min_subtotal', `このクーポンは ${c.minSubtotal} 円以上のご注文で使えます`);
    discount = c.kind === 'percent' ? Math.floor((subtotal * c.value) / 100) : Math.min(c.value, subtotal); // 割引は商品代金を超えない・端数は切り捨て
  }
  // 割引は明細の金額に比例して按分する(税率の異なる商品があっても、税額が正しく出る)。合計は必ず割引額と一致する
  const shares = discount > 0 ? allocate(money(discount, 'JPY'), amounts).map((m) => m.amount) : amounts.map(() => 0);
  const discounted = amounts.map((a, i) => a - shares[i]!);
  const afterDiscount = subtotal - discount;
  const rule = opts.shipping;
  const free = rule.freeOver !== null && afterDiscount >= rule.freeOver;
  const shipping = free ? 0 : rule.flat + (isRemote(opts.prefecture) ? rule.remoteExtra : 0);
  const summary = summarizeInvoice([...discounted.map((d, i) => ({ amount: d, rate: lines[i]!.taxRate as TaxRate })), ...(shipping > 0 ? [{ amount: shipping, rate: 10 as TaxRate }] : [])], { priceMode: 'inclusive' });
  return {
    lines: lines.map((l, i) => ({ ...l, amount: amounts[i]!, discounted: discounted[i]! })),
    subtotal, discount, shipping, total: afterDiscount + shipping, taxTotal: summary.tax, byRate: summary.byRate,
  };
}
