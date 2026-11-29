import { calcPremiumPay, hourlyBase } from "./overtimePay";

// 月給 30 万円（基本給 27 万円 + 資格手当 3 万円。通勤手当 1 万円は基礎から除くので渡さない）、年間休日 120 日、1 日 8 時間
const wage = {
  base: 270000,
  includedAllowances: 30000,
  annualHolidays: 120,
  dailyHours: 8,
};
console.log(Math.round(hourlyBase(wage))); // 1 時間あたり 1,837 円
console.log(
  calcPremiumPay(wage, { overtime: 30, overtimeNight: 5, holiday: 8 }).total,
);
