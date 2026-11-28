import { partialRefund } from './partialRefund';

const order = {
  lines: [{ id: 'pen', unitPrice: 1100, qty: 2, taxRate: 10 as const }, { id: 'tea', unitPrice: 540, qty: 1, taxRate: 8 as const }],
  couponDiscount: 274, pointsUsed: 100, shipping: 500,
};
// ペン 1 本だけ返品: 値引き・ポイントも按分される
console.log(partialRefund(order, [{ id: 'pen', qty: 1 }]));
