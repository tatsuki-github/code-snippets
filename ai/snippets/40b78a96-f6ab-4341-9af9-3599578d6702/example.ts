import { fiscalLabel, fiscalYearRange, isoWeek, isoWeekStart, quarterRange } from './fiscalCalendar';

console.log(fiscalLabel('2027-02-10')); // 2026年度 第4四半期（4 月始まり）
console.log(fiscalYearRange(2026)); // { start: '2026-04-01', end: '2027-03-31' }
console.log(quarterRange(2026, 3)); // { start: '2026-10-01', end: '2026-12-31' }
console.log(fiscalLabel('2026-11-29', 10)); // 10 月始まりなら 2026年度 第1四半期
console.log(isoWeek('2026-01-01'), isoWeekStart(2026, 1)); // 2026 年 第 1 週（月曜は 2025-12-29）
