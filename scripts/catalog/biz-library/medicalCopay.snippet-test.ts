import { describe, expect, it } from "vitest";
import {
  MedicalCopayError,
  applyHighCostLimit,
  copay,
  totalMedicalCost,
} from "./medicalCopay";

const tier = {
  label: "例",
  base: 80_100,
  threshold: 267_000,
  excessRate: 0.01,
  repeatedLimit: 44_400,
};

describe("medicalCopay", () => {
  it("点数 × 10 円が総医療費", () => {
    expect(totalMedicalCost(1234)).toBe(12_340);
    expect(totalMedicalCost(0)).toBe(0);
    expect(() => totalMedicalCost(-1)).toThrow(MedicalCopayError);
  });
  it("窓口負担は総医療費 × 割合、10 円未満は四捨五入", () => {
    expect(copay(1000, 30)).toBe(3000);
    expect(copay(123, 30)).toBe(370); // 1,230 × 0.3 = 369 → 370
    expect(copay(125, 30)).toBe(380); // 1,250 × 0.3 = 375 → 380（四捨五入）
    expect(copay(1000, 10)).toBe(1000);
    expect(copay(1000, 20)).toBe(2000);
    expect(() => copay(1, 150)).toThrow(MedicalCopayError);
  });
  it("高額療養費: 限度額 = 定額 + (総医療費 − 基準) × 1% で頭打ち", () => {
    const r = applyHighCostLimit(150_000, 500_000, tier);
    expect(r.limit).toBe(80_100 + Math.floor((500_000 - 267_000) * 0.01)); // 82,430
    expect(r).toEqual({ payable: 82_430, refunded: 67_570, limit: 82_430 });
  });
  it("限度額以下なら払い戻しなし、基準以下の総医療費は定額のみ、多数回は低い限度額", () => {
    expect(applyHighCostLimit(30_000, 100_000, tier)).toEqual({
      payable: 30_000,
      refunded: 0,
      limit: 80_100,
    });
    expect(
      applyHighCostLimit(150_000, 500_000, tier, { repeated: true }),
    ).toMatchObject({ limit: 44_400, payable: 44_400 });
    expect(applyHighCostLimit(10, 10, { label: "x", base: 100 }).limit).toBe(
      100,
    );
  });
  it("不正な金額は拒否する", () => {
    expect(() => applyHighCostLimit(-1, 0, tier)).toThrow(MedicalCopayError);
  });
});
