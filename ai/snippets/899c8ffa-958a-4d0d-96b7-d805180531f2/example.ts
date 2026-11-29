import {
  EXAMPLE_GIFT_TABLE,
  EXAMPLE_INHERITANCE_TABLE,
  inheritanceTaxTotal,
  quickTax,
} from "./quickTaxTable";

// 贈与税: 暦年の贈与 500 万円 − 基礎控除 110 万円 = 390 万円 → 20% − 25 万円
console.log(quickTax(5_000_000 - 1_100_000, EXAMPLE_GIFT_TABLE)); // 530000

// 相続税の総額: 遺産 1 億円、相続人は配偶者と子 2 人（法定相続分 1/2・1/4・1/4）
const r = inheritanceTaxTotal(
  100_000_000,
  [
    { name: "配偶者", share: 0.5 },
    { name: "子A", share: 0.25 },
    { name: "子B", share: 0.25 },
  ],
  EXAMPLE_INHERITANCE_TABLE,
);
console.log(r.basicDeduction, r.total); // 48,000,000 / 総額
