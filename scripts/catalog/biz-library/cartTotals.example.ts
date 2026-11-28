import { calcCart } from './cartTotals';

const r = calcCart(
  [
    { id: 'pen', unitPrice: 1100, qty: 2, taxRate: 10 },
    { id: 'tea', unitPrice: 540, qty: 1, taxRate: 8 },
  ],
  { coupon: { type: 'percent', value: 10 }, shipping: { fee: 500, freeAtOrOver: 3000 } },
);
console.log(r.total, r.taxByRate, r.freeShippingRemaining); // 2966、あと 534 円で送料無料
