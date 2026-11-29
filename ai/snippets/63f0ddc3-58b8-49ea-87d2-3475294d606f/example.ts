import { basicAllowance, childcareLeavePay, sickPay } from "./socialBenefits";

// 傷病手当金: 標準報酬月額 30 万円 → 日額 6,667 円、15 日分
console.log(
  sickPay({ monthlyStandardRemunerations: Array(12).fill(300000), days: 15 }),
);

// 育児休業給付金: 6 か月の賃金合計 180 万円 → 賃金日額 1 万円。上限・下限は最新の告示の値を渡す（以下は例）
console.log(
  childcareLeavePay({
    wagesBefore6Months: 1_800_000,
    days: 30,
    dailyWageMax: 15_000,
    dailyWageMin: 2_800,
  }),
); // 1 か月 = 10,000 × 30 × 67%

// 基本手当: 給付率の表も最新のものを渡す（以下は例の簡易表）
console.log(
  basicAllowance({
    wagesBefore6Months: 1_800_000,
    dailyWageMax: 15_000,
    dailyWageMin: 2_800,
    dailyAllowanceMax: 8_000,
    bands: [
      { upTo: 5_000, rate: 0.8 },
      { upTo: 12_000, rate: 0.6 },
      { upTo: Infinity, rate: 0.45 },
    ],
  }),
);
