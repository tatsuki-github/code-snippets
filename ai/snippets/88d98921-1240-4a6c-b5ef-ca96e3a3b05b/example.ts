import { csat, ltv, mrrMovement, nps } from './saasMetrics';

const m = mrrMovement({ a: 10000, b: 20000, c: 5000 }, { a: 15000, b: 0, d: 8000 });
console.log(m); // 新規 8,000・拡大 5,000・解約 25,000（b と c）・NRR 約 0.43
console.log(ltv({ arpa: 10000, grossMargin: 0.8, monthlyChurn: 0.02 })); // 400,000
console.log(nps([10, 9, 8, 6, 3]).score, csat([5, 4, 3, 2, 5])); // 0, 0.6
