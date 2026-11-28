import { analyze } from './realEstateYield';

const r = analyze({
  price: 50_000_000, acquisitionCosts: 3_000_000, annualRent: 3_600_000, vacancyRate: 0.05, annualExpenses: 600_000,
  loan: { amount: 40_000_000, annualRate: 0.015, years: 30 },
});
console.log(r.grossYield, r.netYield, r.dscr, r.cashOnCash); // 7.2%、約 5.2%、返済余力、自己資金利回り
