import { breakEven, marginOfSafety, varianceAnalysis } from './budgetVariance';

const { rows, operatingProfit } = varianceAnalysis(
  [
    { account: '売上高', kind: 'revenue', budget: 10_000_000, actual: 9_200_000 },
    { account: '広告費', kind: 'cost', budget: 1_000_000, actual: 1_400_000 },
    { account: '人件費', kind: 'cost', budget: 4_000_000, actual: 3_950_000 },
  ],
  { rateThreshold: 0.1 },
);
console.log(rows.filter((r) => r.material).map((r) => `${r.account}: ${r.variance}（${r.favorable ? '有利' : '不利'}）`));
console.log(operatingProfit); // { budget: 5000000, actual: 3850000, variance: -1150000 }

// 固定費 60 万円、単価 3,000 円、変動費 1,200 円/個
const be = breakEven({ fixedCost: 600_000, price: 3000, variableCost: 1200 });
console.log(be); // breakEvenUnits: 334（333.3 を切り上げ）、breakEvenSales: 1,000,000
if (be.feasible) console.log(marginOfSafety(1_500_000, be.breakEvenSales)); // 約 0.333
