import { lodgingBill } from "./lodgingBill";

// 大人 2 人 + 小学生 1 人 + 幼児 1 人で 2 泊（1 人 15,000 円・サービス料 10%・入湯税 150 円）
console.log(
  lodgingBill({
    adultRatePerNight: 15000,
    nights: 2,
    serviceChargeRate: 0.1,
    hotSpringTaxPerNight: 150,
    groups: [
      { label: "大人", count: 2, rateFactor: 1, hotSpringTaxable: true },
      { label: "小学生", count: 1, rateFactor: 0.7, hotSpringTaxable: true },
      { label: "幼児", count: 1, rateFactor: 0, hotSpringTaxable: false },
    ],
  }),
);
