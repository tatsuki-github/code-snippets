import {
  calcCommission,
  clawback,
  type CommissionPlan,
} from "./commissionPlan";

const plan: CommissionPlan = {
  method: "marginal", // 100 万円までは 5%、それを超えた分は 8%、300 万円超は 10%
  tiers: [
    { from: 0, rate: 0.05 },
    { from: 1_000_000, rate: 0.08 },
    { from: 3_000_000, rate: 0.1 },
  ],
  target: 2_000_000,
  bonuses: [
    { attainment: 1, amount: 30000 },
    { attainment: 1.2, amount: 80000 },
  ],
  cap: 400_000,
};
const r = calcCommission(2_500_000, plan);
console.log(r); // 歩合 50,000 + 120,000 = 170,000・ボーナス 30,000（達成率 125% なら 80,000）
console.log(clawback(r, 2_500_000, 500_000)); // 返品 50 万円分の戻し
