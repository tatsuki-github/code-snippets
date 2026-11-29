import { describe, expect, it } from "vitest";
import {
  ShippingError,
  quoteParcel,
  quoteShipment,
  type RateTable,
} from "./parcelShipping";

const table: RateTable = {
  tiers: [
    { name: "60", maxSizeCm: 60, maxWeightKg: 2 },
    { name: "80", maxSizeCm: 80, maxWeightKg: 5 },
    { name: "100", maxSizeCm: 100, maxWeightKg: 10 },
  ],
  fares: {
    関東: { "60": 800, "80": 950, "100": 1150 },
    北海道: { "60": 1200, "80": 1450, "100": 1700 },
    沖縄: { "60": 2000 },
  },
};

describe("parcelShipping", () => {
  it("3 辺合計と重量の大きい方の区分で運賃を引く", () => {
    expect(
      quoteParcel({ dimsCm: [20, 20, 20], weightKg: 1 }, "関東", table),
    ).toMatchObject({ tier: "60", fare: 800, sizeCm: 60 });
    expect(
      quoteParcel({ dimsCm: [20, 20, 20], weightKg: 3 }, "関東", table).tier,
    ).toBe("80"); // 重量で上の区分
    expect(
      quoteParcel({ dimsCm: [40, 30, 20], weightKg: 1 }, "関東", table).tier,
    ).toBe("100"); // サイズで上の区分
  });
  it("区分の上限ちょうどは同じ区分、わずかに超えると次の区分", () => {
    expect(
      quoteParcel({ dimsCm: [30, 20, 10], weightKg: 2 }, "関東", table).tier,
    ).toBe("60");
    expect(
      quoteParcel({ dimsCm: [30, 20, 10.1], weightKg: 2 }, "関東", table).tier,
    ).toBe("80");
  });
  it("地域で運賃が変わり、加算を足せる", () => {
    expect(
      quoteParcel({ dimsCm: [20, 20, 20], weightKg: 1 }, "北海道", table, {
        surcharge: 300,
      }),
    ).toMatchObject({ fare: 1200, total: 1500 });
  });
  it("容積重量を指定すると、軽くて大きい荷物は大きい方で計算する", () => {
    const small = quoteParcel(
      { dimsCm: [30, 30, 30], weightKg: 1 },
      "関東",
      table,
      { volumetricFactor: 1 / 5000 },
    );
    expect(small.chargeableWeightKg).toBeCloseTo(5.4, 5);
    expect(small.tier).toBe("100");
    expect(() =>
      quoteParcel({ dimsCm: [50, 40, 30], weightKg: 1 }, "関東", table, {
        volumetricFactor: 1 / 5000,
      }),
    ).toThrow("超えて");
  });
  it("複数個口は個口ごとに計算して合計する", () => {
    const r = quoteShipment(
      [
        { dimsCm: [20, 20, 20], weightKg: 1 },
        { dimsCm: [30, 20, 25], weightKg: 3 },
      ],
      "関東",
      table,
    );
    expect(r.quotes.map((q) => q.fare)).toEqual([800, 950]);
    expect(r.total).toBe(1750);
  });
  it("不正な入力・料金表にない地域や区分は拒否する", () => {
    expect(() =>
      quoteParcel({ dimsCm: [0, 1, 1], weightKg: 1 }, "関東", table),
    ).toThrow(ShippingError);
    expect(() =>
      quoteParcel({ dimsCm: [1, 1, 1], weightKg: 0 }, "関東", table),
    ).toThrow(ShippingError);
    expect(() =>
      quoteParcel({ dimsCm: [1, 1, 1], weightKg: 1 }, "月面", table),
    ).toThrow("地域");
    expect(() =>
      quoteParcel({ dimsCm: [30, 20, 25], weightKg: 3 }, "沖縄", table),
    ).toThrow("区分");
    expect(() => quoteShipment([], "関東", table)).toThrow(ShippingError);
  });
});
