import { describe, expect, it } from "vitest";
import {
  PensionError,
  adjustmentFactor,
  breakEvenAge,
  pensionAt,
} from "./pensionTiming";

describe("pensionTiming", () => {
  it("65 歳が基準（1.0）、繰上げは月 0.4% 減、繰下げは月 0.7% 増", () => {
    expect(adjustmentFactor(65, 0)).toBe(1);
    expect(adjustmentFactor(60, 0)).toBe(0.76);
    expect(adjustmentFactor(64, 11)).toBe(0.996);
    expect(adjustmentFactor(66, 0)).toBe(1.084);
    expect(adjustmentFactor(70, 0)).toBe(1.42);
    expect(adjustmentFactor(75, 0)).toBe(1.84);
  });
  it("範囲外・不正な年齢は拒否する", () => {
    expect(() => adjustmentFactor(59, 11)).toThrow(PensionError);
    expect(() => adjustmentFactor(75, 1)).toThrow(PensionError);
    expect(() => adjustmentFactor(65, 12)).toThrow(PensionError);
    expect(() => adjustmentFactor(65.5, 0)).toThrow(PensionError);
  });
  it("受給額: 年額（円未満切り捨て）と月額", () => {
    expect(pensionAt(1_200_000, 70)).toEqual({
      startMonths: 840,
      factor: 1.42,
      annual: 1_704_000,
      monthly: 142_000,
    });
    expect(pensionAt(1_200_000, 60)).toMatchObject({
      annual: 912_000,
      monthly: 76_000,
    });
    expect(() => pensionAt(-1, 65)).toThrow(PensionError);
  });
  it("損益分岐の年齢: 65 歳開始なら null、繰下げ 70 歳は約 82 歳、繰上げ 60 歳は約 81 歳", () => {
    expect(breakEvenAge(65, 0)).toBeNull();
    expect(breakEvenAge(70, 0)).toBeCloseTo(81.9, 1);
    expect(breakEvenAge(60, 0)).toBeCloseTo(80.83, 1);
  });
  it("率を差し替えられる（例: 繰上げ 0.5%/月 の旧制度）", () => {
    const old = {
      earlyPerMonth: 0.005,
      deferPerMonth: 0.007,
      minMonths: 720,
      maxMonths: 900,
      baseMonths: 780,
    };
    expect(adjustmentFactor(60, 0, old)).toBe(0.7);
  });
});
