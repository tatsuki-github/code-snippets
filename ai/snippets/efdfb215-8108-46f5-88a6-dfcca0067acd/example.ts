import { addBusinessDays, addMonths, endOfMonth, getHoliday, isBusinessDay, toJstDate } from './jpHolidays';

console.log(getHoliday('2026-09-22')); // 国民の休日
console.log(isBusinessDay('2026-05-06')); // false（振替休日）
console.log(addBusinessDays('2026-04-28', 3)); // 4/29,5/3-6 を除いた 3 営業日後
console.log(endOfMonth(2026, 5, 'previous')); // 月末が休みなら直前の営業日（支払期日の前倒し）
// 支払期日（翌月末払い）は、年末年始(12/29〜1/3)の銀行休業日も避けるため yearEnd: true を指定する
console.log(endOfMonth(2026, 12, 'next', { yearEnd: true })); // 2027-01-04
// 有効期限: 1/31 取得・1 か月有効 → 2/28(月末にそろえる)。現在時刻は日本時間の日付にしてから渡す
console.log(addMonths('2026-01-31', 1), addMonths('2028-01-31', 1), toJstDate(new Date('2026-11-08T20:00:00Z'))); // 2026-02-28 2028-02-29 2026-11-09
