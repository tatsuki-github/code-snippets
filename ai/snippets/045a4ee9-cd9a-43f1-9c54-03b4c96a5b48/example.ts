import { applyHighCostLimit, copay, totalMedicalCost } from "./medicalCopay";

// 1 か月の診療報酬が 50,000 点（総医療費 50 万円）、3 割負担
const points = 50_000;
const pay = copay(points, 30); // 150,000 円
// 区分は最新の表を渡す（以下は例: 一般的な区分 = 80,100 円 + (総医療費 − 267,000 円) × 1%、多数回 44,400 円）
const tier = {
  label: "例",
  base: 80_100,
  threshold: 267_000,
  excessRate: 0.01,
  repeatedLimit: 44_400,
};
console.log(
  totalMedicalCost(points),
  pay,
  applyHighCostLimit(pay, totalMedicalCost(points), tier),
);
