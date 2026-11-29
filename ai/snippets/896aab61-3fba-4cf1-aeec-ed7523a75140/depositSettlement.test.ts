import { describe, expect, it } from "vitest";
import {
  SettlementError,
  settleDeposit,
  valueRatio,
} from "./depositSettlement";

describe("depositSettlement", () => {
  it("経過年数に応じて価値が直線的に減り、最後でも 1 円分は残る", () => {
    expect(valueRatio(3, 6, 60000)).toBeCloseTo(0.5, 10);
    expect(valueRatio(0, 6, 60000)).toBe(1);
    expect(valueRatio(10, 6, 60000)).toBeCloseTo(1 / 60000, 12);
    expect(valueRatio(10, undefined, 60000)).toBe(1);
    expect(() => valueRatio(1, 0, 100)).toThrow(SettlementError);
  });
  it("借主負担の合計を敷金から引いて返還額を出す", () => {
    const r = settleDeposit({
      deposit: 150000,
      tenancyMonths: 36,
      unpaidRent: 20000,
      items: [
        {
          name: "クロス",
          cost: 60000,
          liability: "tenant",
          usefulLifeYears: 6,
        },
        { name: "畳", cost: 40000, liability: "owner" },
        { name: "フローリング", cost: 30000, liability: "tenant" },
      ],
    });
    expect(r.items.map((i) => i.tenantBurden)).toEqual([30000, 0, 30000]);
    expect(r.repairTenantTotal).toBe(60000);
    expect(r.refund).toBe(70000);
    expect(r.additionalCharge).toBe(0);
    expect(r.items[0]!.ownerBurden).toBe(30000);
  });
  it("負担が敷金を超えれば追加の請求になる", () => {
    const r = settleDeposit({
      deposit: 50000,
      tenancyMonths: 0,
      items: [{ name: "壁の穴", cost: 80000, liability: "tenant" }],
    });
    expect(r.refund).toBe(-30000);
    expect(r.additionalCharge).toBe(30000);
  });
  it("shared は借主の割合だけ負担する", () => {
    const r = settleDeposit({
      deposit: 100000,
      tenancyMonths: 12,
      items: [
        {
          name: "エアコン",
          cost: 100000,
          liability: "shared",
          tenantShare: 0.5,
          usefulLifeYears: 6,
        },
      ],
    });
    // 1 年経過で価値 5/6、借主は半分
    expect(r.items[0]!.tenantBurden).toBe(Math.round(100000 * (5 / 6) * 0.5));
  });
  it("入居期間が長くて耐用年数を過ぎれば、負担は 1 円になる", () => {
    const r = settleDeposit({
      deposit: 100000,
      tenancyMonths: 120,
      items: [
        {
          name: "クロス",
          cost: 60000,
          liability: "tenant",
          usefulLifeYears: 6,
        },
      ],
    });
    expect(r.items[0]!.tenantBurden).toBe(1);
  });
  it("不正な入力は拒否する", () => {
    expect(() =>
      settleDeposit({ deposit: -1, tenancyMonths: 1, items: [] }),
    ).toThrow(SettlementError);
    expect(() =>
      settleDeposit({ deposit: 1, tenancyMonths: -1, items: [] }),
    ).toThrow(SettlementError);
    expect(() =>
      settleDeposit({
        deposit: 1,
        tenancyMonths: 1,
        items: [{ name: "x", cost: 10, liability: "shared" }],
      }),
    ).toThrow("tenantShare");
    expect(() =>
      settleDeposit({
        deposit: 1,
        tenancyMonths: 1,
        items: [{ name: "x", cost: -10, liability: "tenant" }],
      }),
    ).toThrow(SettlementError);
  });
});
