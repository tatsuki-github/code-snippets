import { checkEndDate, earliestEndDate, prorate } from './proration';

// 月額 16,500 円の月極駐車場を 11/10 から契約。初回は 11 月の日割り + 12 月分を前払い
console.log(prorate(16_500, '2026-11-10', '2026-12-31')); // total 28,050(11 月 21 日分 11,550 + 12 月 16,500)
// 30 日で割る契約(2 月も 30 日割り。30 日以上なら満額)
console.log(prorate(16_500, '2027-02-15', '2027-02-28', { basis: 'thirty' }).total); // 14 日分 7,700

// 解約: 1 か月前予告・月末解約のみ
console.log(earliestEndDate('2026-11-10', { noticeMonths: 1, monthEnd: true })); // 2026-12-31
console.log(checkEndDate('2026-11-10', '2026-11-30', { noticeMonths: 1, monthEnd: true })); // too_early
