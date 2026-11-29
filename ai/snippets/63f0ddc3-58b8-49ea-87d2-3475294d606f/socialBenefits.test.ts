import { describe, expect, it } from "vitest";
import {
  BenefitError,
  basicAllowance,
  childcareLeavePay,
  sickPay,
} from "./socialBenefits";

describe("socialBenefits", () => {
  it("傷病手当金: 標準報酬月額の平均 ÷ 30 × 2/3、円未満四捨五入", () => {
    expect(
      sickPay({
        monthlyStandardRemunerations: Array(12).fill(300000),
        days: 15,
      }),
    ).toEqual({ dailyAmount: 6667, total: 100005 });
    expect(
      sickPay({ monthlyStandardRemunerations: [200000, 400000], days: 1 })
        .dailyAmount,
    ).toBe(6667);
    expect(
      sickPay({ monthlyStandardRemunerations: [300000], days: 0 }).total,
    ).toBe(0);
  });
  it("育児休業給付金: 賃金日額 × 日数 × 67%（180 日まで）、以降は 50%", () => {
    const base = {
      wagesBefore6Months: 1_800_000,
      dailyWageMax: 15_000,
      dailyWageMin: 2_800,
    };
    expect(childcareLeavePay({ ...base, days: 30 })).toEqual({
      dailyWage: 10_000,
      amount: 201_000,
      days67: 30,
      days50: 0,
    });
    // 170 日目から 30 日: 10 日が 67%、20 日が 50%
    const r = childcareLeavePay({ ...base, days: 30, startDayIndex: 170 });
    expect(r).toMatchObject({
      days67: 10,
      days50: 20,
      amount: 10_000 * 10 * 0.67 + 10_000 * 20 * 0.5,
    });
  });
  it("賃金日額は上限・下限で頭打ちにする", () => {
    expect(
      childcareLeavePay({
        wagesBefore6Months: 6_000_000,
        days: 30,
        dailyWageMax: 15_000,
        dailyWageMin: 2_800,
      }).dailyWage,
    ).toBe(15_000);
    expect(
      childcareLeavePay({
        wagesBefore6Months: 100_000,
        days: 30,
        dailyWageMax: 15_000,
        dailyWageMin: 2_800,
      }).dailyWage,
    ).toBe(2_800);
  });
  it("基本手当: 賃金日額の区分の率、日額の上限で頭打ち", () => {
    const bands = [
      { upTo: 5_000, rate: 0.8 },
      { upTo: 12_000, rate: 0.6 },
      { upTo: Infinity, rate: 0.45 },
    ];
    const base = {
      dailyWageMax: 15_000,
      dailyWageMin: 2_800,
      dailyAllowanceMax: 8_000,
      bands,
    };
    expect(basicAllowance({ ...base, wagesBefore6Months: 1_800_000 })).toEqual({
      dailyWage: 10_000,
      rate: 0.6,
      dailyAllowance: 6_000,
    });
    expect(
      basicAllowance({ ...base, wagesBefore6Months: 720_000 }),
    ).toMatchObject({ dailyWage: 4_000, dailyAllowance: 3_200 });
    expect(
      basicAllowance({ ...base, wagesBefore6Months: 9_000_000 }),
    ).toMatchObject({ dailyWage: 15_000, dailyAllowance: 6_750 });
    expect(
      basicAllowance({
        ...base,
        dailyAllowanceMax: 5_000,
        wagesBefore6Months: 1_800_000,
      }).dailyAllowance,
    ).toBe(5_000);
  });
  it("不正な入力は拒否する", () => {
    expect(() =>
      sickPay({ monthlyStandardRemunerations: [], days: 1 }),
    ).toThrow(BenefitError);
    expect(() =>
      sickPay({ monthlyStandardRemunerations: [1], days: 1.5 }),
    ).toThrow(BenefitError);
    expect(() =>
      childcareLeavePay({
        wagesBefore6Months: 1,
        days: 1,
        dailyWageMax: 1,
        dailyWageMin: 2,
      }),
    ).toThrow(BenefitError);
    expect(() =>
      basicAllowance({
        wagesBefore6Months: 1,
        dailyWageMax: 2,
        dailyWageMin: 1,
        dailyAllowanceMax: 1,
        bands: [{ upTo: 5, rate: 1 }],
      }),
    ).toThrow("Infinity");
  });
});
