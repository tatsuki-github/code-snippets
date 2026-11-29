import { settleDeposit } from "./depositSettlement";

// 耐用年数は国土交通省のガイドラインに沿って決めて渡す（クロス 6 年など）
const r = settleDeposit({
  deposit: 150000,
  tenancyMonths: 36, // 3 年
  unpaidRent: 20000,
  items: [
    {
      name: "壁クロス張替え（タバコのヤニ）",
      cost: 60000,
      liability: "tenant",
      usefulLifeYears: 6,
    }, // 3 年で価値は半分 → 30,000
    { name: "日焼けによる畳の変色", cost: 40000, liability: "owner" }, // 通常損耗は貸主
    { name: "フローリングの傷", cost: 30000, liability: "tenant" }, // 建物本体は経過年数で減らさない
  ],
});
console.log(r.repairTenantTotal, r.refund); // 60000 70000
