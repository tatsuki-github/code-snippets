import { addBusinessDays, endOfMonth, getHoliday, isBusinessDay } from './jpHolidays';

console.log(getHoliday('2026-09-22')); // 国民の休日
console.log(isBusinessDay('2026-05-06')); // false（振替休日）
console.log(addBusinessDays('2026-04-28', 3)); // 4/29,5/3-6 を除いた 3 営業日後
console.log(endOfMonth(2026, 5, 'previous')); // 月末が休みなら直前の営業日（支払期日の前倒し）
