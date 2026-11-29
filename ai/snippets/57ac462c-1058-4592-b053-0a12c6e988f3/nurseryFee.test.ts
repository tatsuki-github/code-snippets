import { describe, expect, it } from "vitest";
import { NurseryFeeError, nurseryFees, type NurseryInput } from "./nurseryFee";

const tiers = [
  {
    label: "第 1 階層",
    upToIncomeTax: 48_600,
    monthly: { under3: 20_000, over3: 15_000 },
  },
  {
    label: "第 2 階層",
    upToIncomeTax: 97_000,
    monthly: { under3: 30_000, over3: 22_000 },
  },
  {
    label: "第 3 階層",
    upToIncomeTax: Infinity,
    monthly: { under3: 45_000, over3: 30_000 },
  },
];
const base = (over: Partial<NurseryInput> = {}): NurseryInput => ({
  householdIncomeTax: 80_000,
  tiers,
  siblingRule: { rates: [1, 0.5, 0] },
  extensionUnitFee: 300,
  children: [
    { name: "長女", ageGroup: "over3" },
    { name: "次男", ageGroup: "under3", extensionUnits: 10 },
  ],
  ...over,
});

describe("nurseryFee", () => {
  it("所得割額の階層（以下の境界）で年齢区分の保育料を引く", () => {
    expect(nurseryFees(base({ householdIncomeTax: 48_600 })).tier).toBe(
      "第 1 階層",
    );
    expect(nurseryFees(base({ householdIncomeTax: 48_601 })).tier).toBe(
      "第 2 階層",
    );
    expect(nurseryFees(base({ householdIncomeTax: 10_000_000 })).tier).toBe(
      "第 3 階層",
    );
  });
  it("兄弟の軽減: 第 2 子は半額・第 3 子以降は無料、延長保育を足す", () => {
    const r = nurseryFees(base());
    expect(r.children[0]).toMatchObject({
      base: 22_000,
      siblingRate: 1,
      total: 22_000,
    });
    expect(r.children[1]).toMatchObject({
      base: 30_000,
      siblingRate: 0.5,
      afterSibling: 15_000,
      extension: 3_000,
      total: 18_000,
    });
    expect(r.total).toBe(40_000);
    const three = nurseryFees(
      base({
        children: [
          { name: "a", ageGroup: "over3" },
          { name: "b", ageGroup: "over3" },
          { name: "c", ageGroup: "under3" },
          { name: "d", ageGroup: "under3" },
        ],
      }),
    );
    expect(three.children.map((c) => c.siblingRate)).toEqual([1, 0.5, 0, 0]);
  });
  it("order で年長からの順を指定できる（園に通う子の並びとは別）", () => {
    const r = nurseryFees(
      base({
        children: [
          { name: "年少", ageGroup: "under3", order: 2 },
          { name: "年長", ageGroup: "over3", order: 1 },
        ],
      }),
    );
    expect(r.children.map((c) => c.siblingRate)).toEqual([0.5, 1]);
  });
  it("月の途中の入退園は開所日数で日割り（円未満切り捨て）", () => {
    const r = nurseryFees(
      base({
        children: [
          { name: "a", ageGroup: "over3", attendDays: 7, openDays: 20 },
        ],
      }),
    );
    expect(r.children[0]).toMatchObject({
      afterSibling: 22_000,
      prorated: 7_700,
      total: 7_700,
    });
    expect(() =>
      nurseryFees(
        base({
          children: [
            { name: "a", ageGroup: "over3", attendDays: 25, openDays: 20 },
          ],
        }),
      ),
    ).toThrow(NurseryFeeError);
  });
  it("不正な表・入力は拒否する", () => {
    expect(() => nurseryFees(base({ tiers: tiers.slice(0, 2) }))).toThrow(
      "Infinity",
    );
    expect(() => nurseryFees(base({ householdIncomeTax: -1 }))).toThrow(
      NurseryFeeError,
    );
    expect(() => nurseryFees(base({ siblingRule: { rates: [] } }))).toThrow(
      NurseryFeeError,
    );
    expect(() =>
      nurseryFees(base({ siblingRule: { rates: [1, 1.5] } })),
    ).toThrow(NurseryFeeError);
  });
});
