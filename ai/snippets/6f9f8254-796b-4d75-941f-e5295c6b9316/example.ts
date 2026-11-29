import {
  basalMetabolicRate,
  bmi,
  classifyBmi,
  idealWeightKg,
  macrosFromRatio,
  pfcRatio,
  totalDailyEnergy,
} from "./bodyMetrics";

const v = bmi(170, 65);
console.log(v, classifyBmi(v), idealWeightKg(170)); // 22.5 普通体重 63.6
const bmr = basalMetabolicRate("male", 35, 170, 65);
console.log(bmr, totalDailyEnergy(bmr, "moderate")); // 基礎代謝と 1 日の消費エネルギー
console.log(macrosFromRatio(2200, { p: 0.15, f: 0.25, c: 0.6 })); // 目標 2200 kcal の PFC（g）
console.log(pfcRatio({ proteinG: 80, fatG: 60, carbsG: 300 }));
