import { withholdFee } from "./feeWithholding";

// デザイン料 30 万円（請求書で消費税 3 万円を区分）→ 源泉は税抜の 30 万円に 10.21%
console.log(withholdFee({ amount: 300000, consumptionTax: 30000 }));
// { taxableBase: 300000, withholding: 30630, netPayment: 299370, gross: 330000 }

// 150 万円の講演料: 100 万円まで 10.21%、超えた 50 万円は 20.42%
console.log(withholdFee({ amount: 1500000 }).withholding); // 204200
