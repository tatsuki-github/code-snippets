import { incomeTax, retirementDeduction, retirementTaxableIncome, serviceYears } from './retirementIncome';

// 2000-04-01 入社、2026-03-31 退職（勤続 26 年）。退職金 2,500 万円
const years = serviceYears('2000-04-01', '2026-03-31'); // 26
console.log(years, retirementDeduction(years)); // 26 12200000  (800 万円 + 70 万円 × 6 年 = 1,220 万円)

const income = retirementTaxableIncome(25_000_000, { years });
console.log(income); // { deduction: 12200000, difference: 12800000, taxableIncome: 6400000, halved: true }

console.log(incomeTax(income.taxableIncome)); // { base: 852500, surtax: 17902, total: 870402 }
