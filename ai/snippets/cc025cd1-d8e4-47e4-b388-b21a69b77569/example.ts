import { prorateTax } from "./propertyTaxProration";

// 年税額 12 万円、6 月 15 日引渡し（1/1 起算・実日数）→ 買主が負担するのは 6/15〜12/31 の分
console.log(prorateTax({ annualTax: 120000, settlementDate: "2026-06-15" }));
// 関西式（4/1 起算）
console.log(
  prorateTax({ annualTax: 120000, settlementDate: "2026-06-15", basis: "apr1" })
    .buyerPays,
);
