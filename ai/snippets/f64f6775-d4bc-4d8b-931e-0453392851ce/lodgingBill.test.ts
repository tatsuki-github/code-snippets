import { describe, expect, it } from "vitest";
import { LodgingError, lodgingBill, type GuestGroup } from "./lodgingBill";

const adult = (n: number): GuestGroup => ({
  label: "大人",
  count: n,
  rateFactor: 1,
  hotSpringTaxable: true,
});
const child: GuestGroup = {
  label: "小学生",
  count: 1,
  rateFactor: 0.7,
  hotSpringTaxable: true,
};
const infant: GuestGroup = {
  label: "幼児",
  count: 1,
  rateFactor: 0,
  hotSpringTaxable: false,
};

describe("lodgingBill", () => {
  it("宿泊料にサービス料、その合計に消費税、入湯税は消費税の対象外", () => {
    const r = lodgingBill({
      adultRatePerNight: 15000,
      nights: 2,
      serviceChargeRate: 0.1,
      hotSpringTaxPerNight: 150,
      groups: [adult(2), child, infant],
    });
    // 大人 2 人 × 15,000 × 2 泊 = 60,000、小学生 10,500 × 2 = 21,000、幼児 0
    expect(r.roomCharge).toBe(81000);
    expect(r.serviceCharge).toBe(8100);
    expect(r.consumptionTax).toBe(8910); // (81,000 + 8,100) × 10%
    expect(r.hotSpringTax).toBe(150 * 3 * 2); // 幼児は非課税
    expect(r.total).toBe(81000 + 8100 + 8910 + 900);
  });
  it("サービス料なし・税率の指定", () => {
    const r = lodgingBill({
      adultRatePerNight: 10000,
      nights: 1,
      groups: [adult(1)],
      consumptionTaxRate: 0.08,
    });
    expect(r).toMatchObject({
      roomCharge: 10000,
      serviceCharge: 0,
      consumptionTax: 800,
      total: 10800,
    });
  });
  it("宿泊税は 1 人 1 泊の宿泊料の区分の額（消費税の対象外）", () => {
    const table = [
      { upTo: 20000, amount: 0 },
      { upTo: 50000, amount: 200 },
      { upTo: Infinity, amount: 500 },
    ];
    const r = lodgingBill({
      adultRatePerNight: 30000,
      nights: 2,
      groups: [adult(2)],
      lodgingTaxTable: table,
    });
    expect(r.lodgingTax).toBe(200 * 2 * 2);
    expect(r.consumptionTax).toBe(Math.floor(120000 * 0.1));
    expect(
      lodgingBill({
        adultRatePerNight: 15000,
        nights: 1,
        groups: [adult(1)],
        lodgingTaxTable: table,
      }).lodgingTax,
    ).toBe(0);
    expect(() =>
      lodgingBill({
        adultRatePerNight: 30000,
        nights: 1,
        groups: [adult(1)],
        lodgingTaxTable: [{ upTo: 100, amount: 1 }],
      }),
    ).toThrow("宿泊税");
  });
  it("1 人あたりの掛け率の端数は切り捨て", () => {
    const r = lodgingBill({
      adultRatePerNight: 9999,
      nights: 1,
      groups: [
        { label: "子", count: 1, rateFactor: 0.7, hotSpringTaxable: true },
      ],
    });
    expect(r.roomCharge).toBe(6999);
  });
  it("不正な入力は拒否する", () => {
    expect(() =>
      lodgingBill({ adultRatePerNight: 1, nights: 0, groups: [adult(1)] }),
    ).toThrow(LodgingError);
    expect(() =>
      lodgingBill({ adultRatePerNight: 1, nights: 1, groups: [] }),
    ).toThrow(LodgingError);
    expect(() =>
      lodgingBill({ adultRatePerNight: 1, nights: 1, groups: [adult(-1)] }),
    ).toThrow(LodgingError);
    expect(() =>
      lodgingBill({
        adultRatePerNight: 1,
        nights: 1,
        groups: [adult(1)],
        serviceChargeRate: 1.2,
      }),
    ).toThrow(LodgingError);
  });
});
