import { checkExpenses, perDiem } from './expensePolicy';

const rules = [
  { category: '食事', perItemLimit: 3_000, dailyLimit: 5_000 },
  { category: 'タクシー', receiptRequiredOver: 3_000, approvalFrom: 50_000 },
];
const r = checkExpenses([
  { id: 'm1', date: '2026-05-01', category: '食事', amount: 2_500, hasReceipt: true },
  { id: 'm2', date: '2026-05-01', category: '食事', amount: 3_000, hasReceipt: true },
  { id: 't1', date: '2026-05-01', category: 'タクシー', amount: 4_200, hasReceipt: false },
  { id: 'x1', date: '2026-05-02', category: '交際費', amount: 10_000, hasReceipt: true },
], rules);
console.log(r.results.map((x) => `${x.id}: ${x.payable}/${x.amount} ${x.issues.join(',')}`));
console.log(r.totalPayable, r.flagged); // 2500 + 2500 + 4200 = 9200、要確認 ['m2', 't1', 'x1']

console.log(perDiem({ 部長: 5_000, 課長: 4_000, 一般: 3_000 }, '課長', 3)); // 12000
