import { describe, expect, it } from "vitest";
import { FeeWithholdingError, withholdFee } from "./feeWithholding";

describe("feeWithholding", () => {
  it("100 万円以下は 10.21%（円未満は切り捨て）", () => {
    expect(withholdFee({ amount: 300000 })).toEqual({
      taxableBase: 300000,
      withholding: 30630,
      netPayment: 269370,
      gross: 300000,
    });
    expect(withholdFee({ amount: 1000 }).withholding).toBe(102); // 102.1
    expect(withholdFee({ amount: 1_000_000 }).withholding).toBe(102100);
  });
  it("消費税を区分した請求書では、税抜の金額だけが対象で、振込額は消費税を含む", () => {
    const r = withholdFee({ amount: 300000, consumptionTax: 30000 });
    expect(r.withholding).toBe(30630);
    expect(r.gross).toBe(330000);
    expect(r.netPayment).toBe(299370);
  });
  it("100 万円を超える部分は 20.42%", () => {
    expect(withholdFee({ amount: 1_500_000 }).withholding).toBe(
      102100 + 102100,
    ); // 500,000 × 20.42% = 102,100
    expect(withholdFee({ amount: 1_000_001 }).withholding).toBe(102100 + 0); // 1 円 × 20.42% は切り捨てで 0
  });
  it("士業などの特例は 1 万円を引いてから 10.21%", () => {
    expect(withholdFee({ amount: 110000, deduct10000: true }).withholding).toBe(
      10210,
    );
    expect(withholdFee({ amount: 5000, deduct10000: true }).withholding).toBe(
      0,
    );
  });
  it("税率としきい値を差し替えられる", () => {
    expect(
      withholdFee(
        { amount: 1000 },
        { baseRate: 0.2, highRate: 0.3, threshold: 500 },
      ).withholding,
    ).toBe(100 + 150);
  });
  it("不正な入力は拒否する", () => {
    expect(() => withholdFee({ amount: -1 })).toThrow(FeeWithholdingError);
    expect(() => withholdFee({ amount: 1.5 })).toThrow(FeeWithholdingError);
    expect(() => withholdFee({ amount: 1, consumptionTax: -1 })).toThrow(
      FeeWithholdingError,
    );
    expect(() =>
      withholdFee(
        { amount: 1 },
        { baseRate: 0.3, highRate: 0.1, threshold: 1 },
      ),
    ).toThrow(FeeWithholdingError);
  });
});
