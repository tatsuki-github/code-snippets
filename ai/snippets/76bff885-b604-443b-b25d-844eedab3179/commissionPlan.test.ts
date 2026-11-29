import { describe, expect, it } from "vitest";
import {
  CommissionError,
  calcCommission,
  clawback,
  type CommissionPlan,
} from "./commissionPlan";

const tiers = [
  { from: 0, rate: 0.05 },
  { from: 1_000_000, rate: 0.08 },
  { from: 3_000_000, rate: 0.1 },
];

describe("commissionPlan", () => {
  it("累進方式: 段階ごとに超えた部分だけ高い率", () => {
    const plan: CommissionPlan = { method: "marginal", tiers };
    expect(calcCommission(500_000, plan).commission).toBe(25_000);
    expect(calcCommission(2_500_000, plan).commission).toBe(50_000 + 120_000);
    expect(calcCommission(3_500_000, plan).commission).toBe(
      50_000 + 160_000 + 50_000,
    );
  });
  it("全額方式: 到達した段階の率を売上全額にかける（境界ちょうどから上の率）", () => {
    const plan: CommissionPlan = { method: "whole", tiers };
    expect(calcCommission(999_999, plan).commission).toBe(49_999);
    expect(calcCommission(1_000_000, plan).commission).toBe(80_000);
    expect(calcCommission(3_000_000, plan).commission).toBe(300_000);
  });
  it("目標達成率でボーナス（高い達成率の 1 つだけ）", () => {
    const plan: CommissionPlan = {
      method: "marginal",
      tiers,
      target: 2_000_000,
      bonuses: [
        { attainment: 1, amount: 30000 },
        { attainment: 1.2, amount: 80000 },
      ],
    };
    expect(calcCommission(1_900_000, plan).bonus).toBe(0);
    expect(calcCommission(2_000_000, plan).bonus).toBe(30000);
    expect(calcCommission(2_500_000, plan)).toMatchObject({
      bonus: 80000,
      attainment: 1.25,
    });
  });
  it("上限で切り、切った額を返す。保証額で引き上げた差額も返す", () => {
    const plan: CommissionPlan = {
      method: "marginal",
      tiers,
      cap: 100_000,
      floor: 60_000,
    };
    expect(calcCommission(2_500_000, plan)).toMatchObject({
      commission: 100_000,
      capped: 70_000,
      total: 100_000,
    });
    expect(calcCommission(100_000, plan)).toMatchObject({
      commission: 5_000,
      floorTopUp: 55_000,
      total: 60_000,
    });
  });
  it("返品超過のマイナス売上は 0 として扱う", () => {
    expect(calcCommission(-100, { method: "marginal", tiers }).total).toBe(0);
  });
  it("返品・解約の戻しは支払った歩合の実効率で（円未満切り上げ）", () => {
    const plan: CommissionPlan = { method: "marginal", tiers };
    const paid = calcCommission(2_500_000, plan); // 170,000
    expect(clawback(paid, 2_500_000, 500_000)).toBe(34_000);
    expect(clawback(paid, 2_500_000, 0)).toBe(0);
    expect(() => clawback(paid, 2_500_000, 3_000_000)).toThrow(CommissionError);
  });
  it("不正な段階の設定は拒否する", () => {
    expect(() => calcCommission(1, { method: "marginal", tiers: [] })).toThrow(
      CommissionError,
    );
    expect(() =>
      calcCommission(1, {
        method: "marginal",
        tiers: [{ from: 10, rate: 0.1 }],
      }),
    ).toThrow("from=0");
    expect(() =>
      calcCommission(1, {
        method: "marginal",
        tiers: [
          { from: 0, rate: 0.1 },
          { from: 0, rate: 0.2 },
        ],
      }),
    ).toThrow("昇順");
    expect(() =>
      calcCommission(1, { method: "marginal", tiers, target: 0 }),
    ).toThrow(CommissionError);
  });
});
