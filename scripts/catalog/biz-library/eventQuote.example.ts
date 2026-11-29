import { buildQuote, quoteRange, type QuoteInput } from "./eventQuote";

const q: QuoteInput = {
  people: 60,
  serviceChargeRate: 0.1,
  depositRate: 0.3,
  lines: [
    { name: "会場使用料", kind: "fixed", unitPrice: 300000 },
    {
      name: "料理・飲み物",
      kind: "perPerson",
      unitPrice: 12000,
      minPeople: 50,
    },
    {
      name: "引出物",
      kind: "perPerson",
      unitPrice: 4000,
      serviceChargeable: false,
    },
    { name: "装花", kind: "perUnit", unitPrice: 15000, quantity: 8 },
    { name: "立替の郵送費", kind: "fixed", unitPrice: 5000, taxFree: true },
  ],
};
console.log(buildQuote(q)); // 総額・内金・残金
console.log(quoteRange(q, 0.1).high.total); // 人数が 1 割増えた場合
