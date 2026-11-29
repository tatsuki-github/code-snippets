import { describe, expect, it } from "vitest";
import {
  BodyMetricsError,
  basalMetabolicRate,
  bmi,
  classifyBmi,
  idealWeightKg,
  macroEnergy,
  macrosFromRatio,
  pfcRatio,
  totalDailyEnergy,
} from "./bodyMetrics";

describe("bodyMetrics", () => {
  it("BMI = 体重 ÷ 身長(m)²（小数 1 桁）と日本肥満学会の区分（境界は以上で上の区分）", () => {
    expect(bmi(170, 65)).toBe(22.5);
    expect(classifyBmi(18.4)).toBe("低体重");
    expect(classifyBmi(18.5)).toBe("普通体重");
    expect(classifyBmi(24.9)).toBe("普通体重");
    expect(classifyBmi(25)).toBe("肥満(1度)");
    expect(classifyBmi(30)).toBe("肥満(2度)");
    expect(classifyBmi(35)).toBe("肥満(3度)");
    expect(classifyBmi(40)).toBe("肥満(4度)");
  });
  it("標準体重 = 身長(m)² × 22", () => {
    expect(idealWeightKg(170)).toBe(63.6);
    expect(idealWeightKg(160)).toBe(56.3);
  });
  it("基礎代謝（Mifflin-St Jeor）は男女で定数が違う", () => {
    expect(basalMetabolicRate("male", 35, 170, 65)).toBe(
      Math.round(650 + 1062.5 - 175 + 5),
    ); // 1543
    expect(basalMetabolicRate("female", 30, 160, 50)).toBe(
      Math.round(500 + 1000 - 150 - 161),
    ); // 1189
  });
  it("1 日の消費エネルギー = 基礎代謝 × 活動係数（数値でも指定できる）", () => {
    expect(totalDailyEnergy(1500, "low")).toBe(1800);
    expect(totalDailyEnergy(1500, "moderate")).toBe(2325);
    expect(totalDailyEnergy(1500, 2)).toBe(3000);
    expect(() => totalDailyEnergy(1500, 5)).toThrow(BodyMetricsError);
  });
  it("PFC: たんぱく質 4・脂質 9・炭水化物 4 kcal/g でエネルギー比を出す", () => {
    expect(macroEnergy({ proteinG: 80, fatG: 60, carbsG: 300 })).toEqual({
      kcal: 2060,
      proteinKcal: 320,
      fatKcal: 540,
      carbsKcal: 1200,
    });
    expect(pfcRatio({ proteinG: 80, fatG: 60, carbsG: 300 })).toEqual({
      p: 15.5,
      f: 26.2,
      c: 58.3,
    });
    expect(pfcRatio({ proteinG: 0, fatG: 0, carbsG: 0 })).toBeNull();
  });
  it("目標エネルギーと比から g を出す（比の合計は 1）", () => {
    expect(macrosFromRatio(2200, { p: 0.15, f: 0.25, c: 0.6 })).toEqual({
      proteinG: 83,
      fatG: 61,
      carbsG: 330,
    });
    expect(() => macrosFromRatio(2200, { p: 0.2, f: 0.2, c: 0.2 })).toThrow(
      "合計",
    );
  });
  it("範囲外の身長・体重・年齢は拒否する", () => {
    expect(() => bmi(0, 60)).toThrow(BodyMetricsError);
    expect(() => bmi(170, -1)).toThrow(BodyMetricsError);
    expect(() => basalMetabolicRate("male", -1, 170, 60)).toThrow(
      BodyMetricsError,
    );
    expect(() => classifyBmi(NaN)).toThrow(BodyMetricsError);
  });
});
