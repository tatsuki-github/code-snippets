import { checkOvertime, type MonthHours } from "./overtimeLimits";

const months: MonthHours[] = [
  { month: "2026-04", overtime: 30, holiday: 0 },
  { month: "2026-05", overtime: 70, holiday: 8 }, // 45 時間超（特別条項が必要）
  { month: "2026-06", overtime: 85, holiday: 20 }, // 時間外＋休日が 100 時間以上 → 協定があっても違反
];
const r = checkOvertime(months);
console.log(
  r.monthsOver45,
  r.hardViolations.map((v) => `${v.kind}@${v.month}`),
);
