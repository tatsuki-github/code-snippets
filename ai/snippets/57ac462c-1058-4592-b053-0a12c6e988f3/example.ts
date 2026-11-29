import { nurseryFees } from "./nurseryFee";

// 階層・保育料・軽減は自治体の条例の表を転記して渡す（以下は例の数値）
const tiers = [
  {
    label: "第 1 階層",
    upToIncomeTax: 48_600,
    monthly: { under3: 20_000, over3: 15_000 },
  },
  {
    label: "第 2 階層",
    upToIncomeTax: 97_000,
    monthly: { under3: 30_000, over3: 22_000 },
  },
  {
    label: "第 3 階層",
    upToIncomeTax: Infinity,
    monthly: { under3: 45_000, over3: 30_000 },
  },
];
console.log(
  nurseryFees({
    householdIncomeTax: 80_000,
    tiers,
    siblingRule: { rates: [1, 0.5, 0] }, // 第 2 子は半額・第 3 子以降は無料
    extensionUnitFee: 300,
    children: [
      { name: "長女", ageGroup: "over3" },
      { name: "次男", ageGroup: "under3", extensionUnits: 10 },
    ],
  }),
);
