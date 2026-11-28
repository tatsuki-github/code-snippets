import { balance, fiveDayDuty, grantSchedule } from './paidLeave';

const worker = { hireDate: '2024-04-01', weeklyDays: 5, weeklyHours: 40 };
const { grants, next } = grantSchedule(worker, '2026-11-29');
console.log(grants.map((g) => `${g.date}: ${g.days}日（失効 ${g.expiresOn}）`)); // 2024-10-01: 10 / 2025-10-01: 11 / 2026-10-01: 12
console.log(next); // { date: '2027-10-01', days: 14 }

console.log(fiveDayDuty(grants[2]!, 2, '2027-08-01')); // 2026-10-01 付与分: 期限 2027-10-01、あと 3 日、時季指定が必要
console.log(balance(grants, [{ date: '2025-02-10', days: 3 }, { date: '2026-11-01', days: 2 }], '2026-11-29'));
