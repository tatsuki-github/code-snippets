import { describe, expect, it } from "vitest";
import {
  AllergenError,
  buildAllergenReport,
  checkMenuForPerson,
  type Dish,
} from "./allergenLabel";

const curry: Dish = {
  name: "カレー",
  ingredients: [
    {
      name: "ルウ",
      parts: [
        { name: "小麦粉", allergens: ["小麦"] },
        { name: "バター", allergens: ["乳"] },
      ],
    },
    { name: "豚肉", allergens: ["豚肉"] },
  ],
  sharedEquipmentAllergens: ["えび", "小麦"],
};
const salad: Dish = { name: "サラダ", ingredients: [{ name: "レタス" }] };

describe("allergenLabel", () => {
  it("加工品の中身まで集計し、義務の品目と推奨などを分ける", () => {
    const r = buildAllergenReport(curry);
    expect(r.contains).toEqual(["小麦", "乳"]);
    expect(r.otherContains).toEqual(["豚肉"]);
    expect(r.label).toBe("（一部に小麦・乳を含む）");
  });
  it("混入の可能性は、すでに含むものを除いて注意書きにする", () => {
    const r = buildAllergenReport(curry);
    expect(r.mayContain).toEqual(["えび"]);
    expect(r.caution).toBe("本品はえびを使用した設備で調理しています。");
  });
  it("アレルゲンが無ければ表示は空", () => {
    expect(buildAllergenReport(salad)).toEqual({
      contains: [],
      otherContains: [],
      mayContain: [],
      label: "",
      caution: "",
    });
  });
  it("義務の品目の一覧を差し替えられる", () => {
    expect(buildAllergenReport(curry, ["豚肉"]).contains).toEqual(["豚肉"]);
  });
  it("利用者のアレルゲンと突き合わせて、食べられない・要確認・安全に分ける", () => {
    const r = checkMenuForPerson([curry, salad], ["乳", "えび"]);
    expect(r.unsafe.map((u) => [u.dish, u.unsafe])).toEqual([
      ["カレー", ["乳"]],
    ]);
    const r2 = checkMenuForPerson([curry, salad], ["えび"]);
    expect(r2.risky.map((x) => x.dish)).toEqual(["カレー"]);
    expect(r2.safe).toEqual(["サラダ"]);
  });
  it("入れ子が深すぎる原材料は拒否する", () => {
    let ing: Dish["ingredients"][number] = { name: "x", allergens: ["卵"] };
    for (let i = 0; i < 12; i++) ing = { name: `n${i}`, parts: [ing] };
    expect(() =>
      buildAllergenReport({ name: "d", ingredients: [ing] }),
    ).toThrow(AllergenError);
  });
});
