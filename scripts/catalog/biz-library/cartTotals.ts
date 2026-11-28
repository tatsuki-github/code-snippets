/**
 * ショッピングカートの合計計算（割引の按分・送料無料のしきい値・税率別の消費税・端数処理）。外部ライブラリ不要。
 * 金額は円の整数。税率は 10 / 8。内税（税込価格）でも外税でも、税率ごとに 1 回だけ端数処理する（適格請求書の方式）。
 */
export type CartItem = { id: string; unitPrice: number; qty: number; taxRate: 10 | 8 };
export type Coupon = { type: 'percent'; value: number; maxDiscount?: number } | { type: 'fixed'; value: number };
export type Shipping = { fee: number; freeAtOrOver?: number; taxRate?: 10 | 8 };
export type CartOptions = {
  /** unitPrice が税込か（既定 true） */
  pricesIncludeTax?: boolean;
  coupon?: Coupon;
  shipping?: Shipping;
  /** 税の端数処理（既定 floor） */
  rounding?: 'floor' | 'round' | 'ceil';
};
export class CartError extends Error {}

export type CartResult = {
  lines: { id: string; amount: number; discount: number; net: number }[]; // net: 割引後（税込または税抜は入力どおり）
  subtotal: number;
  discount: number;
  shipping: number;
  total: number; // 支払総額（税込）
  taxByRate: { rate: 10 | 8; taxable: number; tax: number }[]; // taxable は税抜
  freeShippingRemaining: number | null; // あといくらで送料無料か
};

const roundFn = { floor: Math.floor, round: Math.round, ceil: Math.ceil };

/** 総額 total を weights に比例して整数で配る（最大剰余法。合計は必ず total に一致） */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const base = raw.map(Math.floor);
  let left = total - base.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    base[i]!++;
    left--;
  }
  return base;
}

export function calcCart(items: CartItem[], o: CartOptions = {}): CartResult {
  if (!items.length) throw new CartError('カートが空です');
  const inclusive = o.pricesIncludeTax ?? true;
  const rnd = roundFn[o.rounding ?? 'floor'];
  for (const it of items) {
    if (!Number.isInteger(it.unitPrice) || it.unitPrice < 0 || !Number.isInteger(it.qty) || it.qty < 1) throw new CartError(`単価・数量が不正です: ${it.id}`);
    if (it.taxRate !== 10 && it.taxRate !== 8) throw new CartError(`税率は 10 か 8 です: ${it.id}`);
  }
  const amounts = items.map((it) => it.unitPrice * it.qty);
  const subtotal = amounts.reduce((a, b) => a + b, 0);

  let discount = 0;
  const c = o.coupon;
  if (c) {
    if (!(c.value >= 0)) throw new CartError('クーポンの値が不正です');
    discount = c.type === 'fixed' ? c.value : Math.floor((subtotal * c.value) / 100);
    if (c.type === 'percent' && c.value > 100) throw new CartError('割合は 100 以下にしてください');
    if (c.type === 'percent' && c.maxDiscount !== undefined) discount = Math.min(discount, c.maxDiscount);
    discount = Math.min(discount, subtotal); // 商品代金を超えて値引きしない
  }
  const discounts = allocate(discount, amounts);
  const lines = items.map((it, i) => ({ id: it.id, amount: amounts[i]!, discount: discounts[i]!, net: amounts[i]! - discounts[i]! }));

  // 送料は割引後の商品代金（税込換算）で無料判定する
  const grossAfter = (() => {
    const bucket = new Map<number, number>();
    items.forEach((it, i) => bucket.set(it.taxRate, (bucket.get(it.taxRate) ?? 0) + lines[i]!.net));
    let sum = 0;
    for (const [rate, net] of bucket) sum += inclusive ? net : net + rnd((net * rate) / 100);
    return sum;
  })();
  const sh = o.shipping;
  const free = !!sh && sh.freeAtOrOver !== undefined && grossAfter >= sh.freeAtOrOver;
  const shippingGross = sh && !free ? sh.fee : 0; // 送料は税込で指定する
  const shippingRate = sh?.taxRate ?? 10;

  // 税率ごとに 1 回だけ端数処理（送料も同じ税率のグループへ）
  const groups = new Map<10 | 8, number>();
  items.forEach((it, i) => groups.set(it.taxRate, (groups.get(it.taxRate) ?? 0) + lines[i]!.net));
  const taxByRate: CartResult['taxByRate'] = [];
  let total = 0;
  for (const rate of [10, 8] as const) {
    const goods = groups.get(rate) ?? 0;
    const ship = shippingRate === rate ? shippingGross : 0;
    if (goods === 0 && ship === 0) continue;
    if (inclusive) {
      const gross = goods + ship;
      const tax = rnd((gross * rate) / (100 + rate));
      taxByRate.push({ rate, taxable: gross - tax, tax });
      total += gross;
    } else {
      // 外税: 商品は税抜、送料は税込指定なので税抜へ戻してから合算
      const shipNet = ship - rnd((ship * rate) / (100 + rate));
      const taxable = goods + shipNet;
      const tax = rnd((taxable * rate) / 100);
      taxByRate.push({ rate, taxable, tax });
      total += taxable + tax;
    }
  }
  const freeShippingRemaining = sh && sh.freeAtOrOver !== undefined ? Math.max(0, sh.freeAtOrOver - grossAfter) : null;
  return { lines, subtotal, discount, shipping: shippingGross, total, taxByRate, freeShippingRemaining };
}
