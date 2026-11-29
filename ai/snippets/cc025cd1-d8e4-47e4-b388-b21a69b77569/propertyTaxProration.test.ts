import { describe, expect, it } from "vitest";
import { ProrationError, prorateTax } from "./propertyTaxProration";

describe("propertyTaxProration", () => {
  it("1/1 起算: 引渡日から年末までが買主の負担（引渡日を含む）", () => {
    const r = prorateTax({ annualTax: 36500, settlementDate: "2026-07-01" });
    expect(r).toMatchObject({
      periodStart: "2026-01-01",
      periodEnd: "2026-12-31",
      totalDays: 365,
      sellerDays: 181,
      buyerDays: 184,
    });
    expect(r.buyerPays).toBe((36500 * 184) / 365); // 18400
    expect(r.sellerShare + r.buyerPays).toBe(36500);
  });
  it("4/1 起算: 1〜3 月の引渡しは前年度に属する", () => {
    const r = prorateTax({
      annualTax: 36500,
      settlementDate: "2026-02-01",
      basis: "apr1",
    });
    expect(r).toMatchObject({
      periodStart: "2025-04-01",
      periodEnd: "2026-03-31",
      totalDays: 365,
      sellerDays: 306,
    });
    expect(
      prorateTax({
        annualTax: 100,
        settlementDate: "2026-04-01",
        basis: "apr1",
      }),
    ).toMatchObject({ sellerDays: 0, buyerDays: 365, buyerPays: 100 });
  });
  it("引渡しが起算日なら買主が全額、年の最終日なら 1 日分", () => {
    expect(
      prorateTax({ annualTax: 36500, settlementDate: "2026-01-01" }).buyerPays,
    ).toBe(36500);
    expect(
      prorateTax({ annualTax: 36500, settlementDate: "2026-12-31" }).buyerPays,
    ).toBe(100);
  });
  it("うるう年は実日数なら 366 日、365 を指定すれば 365 日で割る", () => {
    expect(
      prorateTax({ annualTax: 36600, settlementDate: "2028-07-01" }).totalDays,
    ).toBe(366);
    const r = prorateTax({
      annualTax: 36500,
      settlementDate: "2028-12-31",
      dayCount: "365",
    });
    expect(r.totalDays).toBe(365);
    expect(r.sellerDays).toBe(365); // 上限で頭打ち
    expect(r.buyerPays).toBe(0);
  });
  it("買主の分は円未満を切り捨て、売主との合計は年税額に一致する", () => {
    const r = prorateTax({ annualTax: 100000, settlementDate: "2026-03-10" });
    expect(Number.isInteger(r.buyerPays)).toBe(true);
    expect(r.sellerShare + r.buyerPays).toBe(100000);
  });
  it("不正な日付・税額は拒否する", () => {
    expect(() =>
      prorateTax({ annualTax: 1, settlementDate: "2026-02-30" }),
    ).toThrow(ProrationError);
    expect(() =>
      prorateTax({ annualTax: 1, settlementDate: "2026/01/01" }),
    ).toThrow(ProrationError);
    expect(() =>
      prorateTax({ annualTax: -1, settlementDate: "2026-01-01" }),
    ).toThrow(ProrationError);
    expect(() =>
      prorateTax({ annualTax: 1.5, settlementDate: "2026-01-01" }),
    ).toThrow(ProrationError);
  });
});
