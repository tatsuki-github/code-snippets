import { annualRenewal, calcLaborInsurance } from "./laborInsurance";

// 料率は厚生労働省の最新の告示を渡す（以下は例の数値）
const rates = {
  workersComp: 0.003,
  employmentTotal: 0.0155,
  employmentWorker: 0.006,
  generalContribution: 0.00002,
};
const wages = { workersCompWages: 60_000_000, employmentWages: 55_000_000 };
console.log(calcLaborInsurance(wages, rates));
console.log(annualRenewal(wages, rates, 800_000));
