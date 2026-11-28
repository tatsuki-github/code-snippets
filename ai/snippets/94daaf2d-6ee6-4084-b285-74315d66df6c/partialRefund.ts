/**
 * 部分返金の按分。注文全体に対する値引き（クーポン）・ポイント利用・送料・税を、返品する行へ按分して、
 * 返金額・戻すポイント・戻す税額を出す。端数は最大剰余法で配るので、全部返品すれば元の支払額に一致する。外部ライブラリ不要。
 */
export type OrderLine = { id: string; unitPrice: number; qty: number; taxRate: 10 | 8 }; // 税込の単価
export type Order = { lines: OrderLine[]; couponDiscount?: number; pointsUsed?: number; shipping?: number };
export class RefundError extends Error {}

function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const base = raw.map(Math.floor);
  let left = total - base.reduce((a, b) => a + b, 0);
  for (const { i } of raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i)) {
    if (left-- <= 0) break;
    base[i]!++;
  }
  return base;
}

/**
 * returns: 返品する行と数量（単位ごと）。refundShipping: 送料も返すか（全返品のときなど）。
 * 戻り値の cash は現金・カードへの返金、points は戻すポイント。cash + points = 返品した商品の値引き後の金額（+ 送料）。
 */
export function partialRefund(order: Order, returns: { id: string; qty: number; alreadyReturned?: number }[], opts: { refundShipping?: boolean } = {}) {
  const lines = order.lines;
  const amounts = lines.map((l) => l.unitPrice * l.qty);
  const gross = amounts.reduce((a, b) => a + b, 0);
  const coupon = order.couponDiscount ?? 0, points = order.pointsUsed ?? 0;
  if (coupon + points > gross) throw new RefundError('値引きとポイントが商品代金を超えています');
  // 値引き → ポイントの順に、行の金額に比例して按分（ポイントは値引き後の金額に比例）
  const couponShare = allocate(coupon, amounts);
  const afterCoupon = amounts.map((a, i) => a - couponShare[i]!);
  const pointShare = allocate(points, afterCoupon);
  let goods = 0, pointsBack = 0;
  const tax: Record<number, number> = {};
  const detail = returns.map((r) => {
    const i = lines.findIndex((l) => l.id === r.id);
    if (i < 0) throw new RefundError(`注文にない行です: ${r.id}`);
    const l = lines[i]!;
    const done = r.alreadyReturned ?? 0;
    if (!Number.isInteger(r.qty) || r.qty < 1 || done < 0 || r.qty + done > l.qty) throw new RefundError(`返品数が不正です: ${r.id}`);
    // 単位ごとに「全体の按分額」を数量で割る代わりに、返品前後の累計差で出す（端数が累積しても全返品で一致）
    const upTo = (n: number) => ({ c: Math.floor((couponShare[i]! * n) / l.qty), p: Math.floor((pointShare[i]! * n) / l.qty) });
    const full = r.qty + done === l.qty;
    const before = upTo(done), after = full ? { c: couponShare[i]!, p: pointShare[i]! } : upTo(done + r.qty);
    const lineAmount = l.unitPrice * r.qty - (after.c - before.c);
    const p = after.p - before.p;
    goods += lineAmount;
    pointsBack += p;
    const cashPart = lineAmount - p;
    tax[l.taxRate] = (tax[l.taxRate] ?? 0) + Math.floor((cashPart * l.taxRate) / (100 + l.taxRate));
    return { id: r.id, qty: r.qty, amount: lineAmount, points: p, cash: cashPart };
  });
  const shipping = opts.refundShipping ? order.shipping ?? 0 : 0;
  return { lines: detail, cash: goods - pointsBack + shipping, points: pointsBack, shipping, taxIncluded: tax };
}
