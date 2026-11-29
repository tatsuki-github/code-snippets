import { describe, expect, it } from "vitest";
import {
  PayError,
  calcPremiumPay,
  hourlyBase,
  monthlyScheduledHours,
} from "./overtimePay";

const wage = {
  base: 270000,
  includedAllowances: 30000,
  annualHolidays: 120,
  dailyHours: 8,
};

describe("overtimePay", () => {
  it("月平均所定労働時間 = (365 − 年間休日) × 所定時間 ÷ 12", () => {
    expect(monthlyScheduledHours(120, 8)).toBeCloseTo((245 * 8) / 12, 10);
    expect(() => monthlyScheduledHours(365, 8)).toThrow(PayError);
    expect(() => monthlyScheduledHours(120, 0)).toThrow(PayError);
  });
  it("基礎賃金は基本給と基礎に入る手当を月平均所定労働時間で割る", () => {
    expect(hourlyBase(wage)).toBeCloseTo(300000 / ((245 * 8) / 12), 8);
  });
  it("時間外 25%・深夜 25%・休日 35%、重なる分は率を足す", () => {
    const h = hourlyBase(wage);
    const r = calcPremiumPay(wage, {
      overtime: 10,
      overtimeNight: 2,
      nightOnly: 1,
      holiday: 8,
      holidayNight: 1,
    });
    expect(r.items.map((i) => i.label)).toEqual([
      "時間外",
      "時間外・深夜",
      "深夜",
      "法定休日",
      "法定休日・深夜",
    ]);
    expect(r.items.map((i) => i.rate)).toEqual([0.25, 0.5, 0.25, 0.35, 0.6]);
    expect(r.items[0]!.amount).toBe(Math.round(h * 10 * 0.25));
    expect(r.total).toBe(r.items.reduce((s, i) => s + i.amount, 0));
  });
  it("月 60 時間を超えた時間外は 50%（休日は数えない）", () => {
    const r = calcPremiumPay(wage, { overtime: 70, holiday: 20 });
    expect(r.items.find((i) => i.label === "時間外")!.hours).toBe(60);
    expect(
      r.items.find((i) => i.label === "時間外（月 60 時間超）")!,
    ).toMatchObject({ hours: 10, rate: 0.5 });
    expect(
      calcPremiumPay(wage, { overtime: 60 }).items.map((i) => i.label),
    ).toEqual(["時間外"]);
  });
  it("60 時間超が深夜と重なる場合は、時間外・深夜の側から 50% + 25%", () => {
    const r = calcPremiumPay(wage, { overtime: 50, overtimeNight: 15 }); // 合計 65 → 超過 5 は通常分から先に
    expect(
      r.items.find((i) => i.label === "時間外（月 60 時間超）")!.hours,
    ).toBe(5);
    const r2 = calcPremiumPay(wage, { overtime: 2, overtimeNight: 70 }); // 超過 12 のうち通常 2、深夜 10
    expect(
      r2.items.find((i) => i.label === "時間外（月 60 時間超）・深夜")!,
    ).toMatchObject({ hours: 10, rate: 0.75 });
  });
  it("割増率は差し替えられ、不正な時間は拒否する", () => {
    const r = calcPremiumPay(
      wage,
      { overtime: 10 },
      { overtime: 0.5, night: 0.25, holiday: 0.35, overtimeOver60: 0.75 },
    );
    expect(r.items[0]!.rate).toBe(0.5);
    expect(() => calcPremiumPay(wage, { overtime: -1 })).toThrow(PayError);
  });
});
