import { quoteParcel, type RateTable } from "./parcelShipping";

// 料金表は運送会社の最新の表を転記して渡す（以下は例の数値）
const table: RateTable = {
  tiers: [
    { name: "60", maxSizeCm: 60, maxWeightKg: 2 },
    { name: "80", maxSizeCm: 80, maxWeightKg: 5 },
    { name: "100", maxSizeCm: 100, maxWeightKg: 10 },
  ],
  fares: {
    関東: { "60": 800, "80": 950, "100": 1150 },
    北海道: { "60": 1200, "80": 1450, "100": 1700 },
  },
};
console.log(quoteParcel({ dimsCm: [30, 20, 25], weightKg: 3 }, "関東", table)); // 3 辺 75cm・3kg → 80 区分 950 円
