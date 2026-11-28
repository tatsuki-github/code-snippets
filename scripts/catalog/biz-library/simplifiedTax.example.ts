import { isTwentyPercentAvailable, simplifiedTax, twentyPercentSpecial } from './simplifiedTax';

// 年間の課税売上（税抜）: 小売 800 万円（標準税率）、サービス 100 万円
const sales = [{ category: 2 as const, taxRate: 10 as const, amount: 8_000_000 }, { category: 5 as const, taxRate: 10 as const, amount: 1_000_000 }];
const r = simplifiedTax(sales);
console.log(r.method, r.payableNational, r.local, r.total); // 小売が 88% なので 75% 特例（80%）が有利
console.log(twentyPercentSpecial(sales).total, isTwentyPercentAvailable('2027-01-01')); // 2027 年の課税期間では 2 割特例は使えない
