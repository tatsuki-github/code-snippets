import { describe, expect, it } from "vitest";
import {
  RecipeError,
  convertVolume,
  formatAmount,
  mlToSpoon,
  scaleRecipe,
  volumeToGrams,
} from "./recipeScale";

describe("recipeScale", () => {
  it("小数を読みやすい分数に整える", () => {
    expect(formatAmount(1.5)).toBe("1 1/2");
    expect(formatAmount(0.33)).toBe("1/3");
    expect(formatAmount(2)).toBe("2");
    expect(formatAmount(0.74)).toBe("3/4");
    expect(formatAmount(0.95)).toBe("1");
    expect(formatAmount(0)).toBe("0");
    expect(() => formatAmount(-1)).toThrow(RecipeError);
  });
  it("人数に比例して増減し、g・ml は整数、個数は分数で表示", () => {
    const r = scaleRecipe(
      [
        { name: "鶏もも肉", amount: 300, unit: "g" },
        { name: "玉ねぎ", amount: 1, unit: "個" },
        { name: "水", amount: 400, unit: "ml" },
      ],
      2,
      5,
    );
    expect(r.map((x) => x.display)).toEqual([
      "鶏もも肉 750g",
      "玉ねぎ 2 1/2個",
      "水 1000ml",
    ]);
  });
  it("「少々」「適量」は増減させない", () => {
    const r = scaleRecipe(
      [{ name: "胡椒", amount: null, unit: "少々" }],
      2,
      10,
    );
    expect(r[0]!.display).toBe("胡椒 少々");
    expect(r[0]!.amount).toBeNull();
  });
  it("調味料は指数でゆるやかに増減（倍にしても倍にしない）", () => {
    const r = scaleRecipe(
      [{ name: "塩", amount: 1, unit: "小さじ", seasoning: true }],
      2,
      4,
      { seasoningExponent: 0.8 },
    );
    expect(r[0]!.amount).toBeCloseTo(2 ** 0.8, 10);
    expect(r[0]!.display).toBe("塩 1 3/4小さじ");
    expect(() => scaleRecipe([], 2, 4, { seasoningExponent: 1.5 })).toThrow(
      RecipeError,
    );
  });
  it("ml を大さじ・小さじ・カップに", () => {
    expect(mlToSpoon(45).display).toBe("大さじ3");
    expect(mlToSpoon(7.5).display).toBe("小さじ1 1/2");
    expect(mlToSpoon(300).display).toBe("カップ1 1/2");
  });
  it("体積の換算と、比重での重さ", () => {
    expect(convertVolume(2, "大さじ", "ml")).toBe(30);
    expect(convertVolume(1, "カップ", "大さじ")).toBeCloseTo(13.3333, 3);
    expect(convertVolume(30, "ml", "小さじ")).toBe(6);
    expect(volumeToGrams(15, 0.92)).toBe(13.8);
    expect(() => volumeToGrams(15, 0)).toThrow(RecipeError);
    expect(() => scaleRecipe([], 0, 2)).toThrow(RecipeError);
  });
});
