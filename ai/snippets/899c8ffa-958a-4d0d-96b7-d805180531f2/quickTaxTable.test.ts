import { describe, expect, it } from "vitest";
import {
  EXAMPLE_GIFT_TABLE,
  EXAMPLE_INHERITANCE_TABLE,
  QuickTaxError,
  inheritanceBasicDeduction,
  inheritanceTaxTotal,
  quickTax,
} from "./quickTaxTable";

describe("quickTaxTable", () => {
  it("速算表: 税率をかけて控除額を引く（境界は以下の区分）", () => {
    expect(quickTax(3_900_000, EXAMPLE_GIFT_TABLE)).toBe(530_000); // 20% − 25 万
    expect(quickTax(2_000_000, EXAMPLE_GIFT_TABLE)).toBe(200_000); // 10%
    expect(quickTax(2_000_001, EXAMPLE_GIFT_TABLE)).toBe(200_000); // 15% − 10 万 = 200,000.15 → 切り捨て
    expect(quickTax(0, EXAMPLE_GIFT_TABLE)).toBe(0);
    expect(quickTax(-5, EXAMPLE_GIFT_TABLE)).toBe(0);
  });
  it("表の境界で税額が連続する（控除額の整合）", () => {
    for (const t of [EXAMPLE_GIFT_TABLE, EXAMPLE_INHERITANCE_TABLE]) {
      for (let i = 0; i < t.length - 1; i++) {
        const edge = t[i]!.upTo;
        expect(
          Math.abs(quickTax(edge, t) - quickTax(edge + 1, t)),
        ).toBeLessThanOrEqual(1);
      }
    }
  });
  it("相続税の基礎控除 = 3,000 万円 + 600 万円 × 法定相続人の数", () => {
    expect(inheritanceBasicDeduction(3)).toBe(48_000_000);
    expect(inheritanceBasicDeduction(0)).toBe(30_000_000);
    expect(() => inheritanceBasicDeduction(-1)).toThrow(QuickTaxError);
  });
  it("相続税の総額: 課税遺産総額を法定相続分で分けて、速算表で税額を合計する", () => {
    const r = inheritanceTaxTotal(
      100_000_000,
      [
        { name: "配偶者", share: 0.5 },
        { name: "子A", share: 0.25 },
        { name: "子B", share: 0.25 },
      ],
      EXAMPLE_INHERITANCE_TABLE,
    );
    expect(r.taxableEstate).toBe(52_000_000);
    expect(r.perHeir.map((p) => p.legalAmount)).toEqual([
      26_000_000, 13_000_000, 13_000_000,
    ]);
    // 26,000,000 × 15% − 500,000 = 3,400,000 / 13,000,000 × 15% − 500,000 = 1,450,000
    expect(r.perHeir.map((p) => p.tax)).toEqual([
      3_400_000, 1_450_000, 1_450_000,
    ]);
    expect(r.total).toBe(6_300_000);
  });
  it("遺産が基礎控除以下なら課税なし", () => {
    expect(
      inheritanceTaxTotal(
        30_000_000,
        [{ name: "a", share: 1 }],
        EXAMPLE_INHERITANCE_TABLE,
      ),
    ).toMatchObject({ taxableEstate: 0, total: 0 });
  });
  it("不正な表・法定相続分は拒否する", () => {
    expect(() => quickTax(1, [])).toThrow(QuickTaxError);
    expect(() => quickTax(1, [{ upTo: 10, rate: 0.1, deduction: 0 }])).toThrow(
      "Infinity",
    );
    expect(() =>
      quickTax(1, [
        { upTo: 10, rate: 0.1, deduction: 0 },
        { upTo: 5, rate: 0.2, deduction: 0 },
        { upTo: Infinity, rate: 0.3, deduction: 0 },
      ]),
    ).toThrow("昇順");
    expect(() =>
      inheritanceTaxTotal(
        1,
        [{ name: "a", share: 0.5 }],
        EXAMPLE_INHERITANCE_TABLE,
      ),
    ).toThrow("合計");
    expect(() => inheritanceTaxTotal(1, [], EXAMPLE_INHERITANCE_TABLE)).toThrow(
      QuickTaxError,
    );
  });
});
