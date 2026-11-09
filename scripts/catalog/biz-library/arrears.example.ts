import { applyPayment, lateDays, lateFee } from './arrears';

// 管理費 30,000 円が 10/31 期限。11/30 に入金 → 30 日遅れ、年 3% で 73 円
console.log(lateDays('2026-10-31', '2026-11-30')); // 30
console.log(lateFee(30000, '2026-10-31', '2026-11-30', { annualRate: 0.03 })); // 73

// 2 か月分が溜まっている。25,000 円の入金は、古い月の損害金 → 元本の順に充てる
const r = applyPayment(
  [{ id: '2026-09', dueOn: '2026-09-30', principal: 20000 }, { id: '2026-10', dueOn: '2026-10-31', principal: 20000 }],
  { amount: 25000, paidOn: '2026-11-10' },
  { annualRate: 0.03 },
);
console.log(r.settlements[0]); // 9 月分: 損害金 + 元本
console.log(r.overpaid); // 0
