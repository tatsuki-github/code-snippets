import { describe, expect, it } from "vitest";
import {
  LaborInsuranceError,
  annualRenewal,
  calcLaborInsurance,
  floorToThousand,
} from "./laborInsurance";

const rates = {
  workersComp: 0.003,
  employmentTotal: 0.0155,
  employmentWorker: 0.006,
  generalContribution: 0.00002,
};
const wages = { workersCompWages: 60_000_999, employmentWages: 55_000_000 };

describe("laborInsurance", () => {
  it("賃金総額は千円未満を切り捨てる", () => {
    expect(floorToThousand(60_000_999)).toBe(60_000_000);
    expect(floorToThousand(999)).toBe(0);
    expect(() => floorToThousand(-1)).toThrow(LaborInsuranceError);
  });
  it("労災・雇用・一般拠出金の保険料を、各保険料ごとに円未満切り捨て", () => {
    const r = calcLaborInsurance(wages, rates);
    expect(r).toMatchObject({
      workersCompBase: 60_000_000,
      workersCompPremium: 180_000,
      employmentPremium: 852_500,
      employmentWorkerPortion: 330_000,
      generalContribution: 1_200,
    });
    expect(r.total).toBe(180_000 + 852_500 + 1_200);
  });
  it("年度更新: 確定と概算の差を精算し、今年度の概算と一般拠出金を合わせて納付額にする", () => {
    const r = annualRenewal(wages, rates, 1_000_000);
    expect(r.confirmedPremium).toBe(1_032_500);
    expect(r.settlement).toBe(32_500); // 不足
    expect(r.newProvisional).toBe(1_032_500);
    expect(r.payable).toBe(1_032_500 + 32_500 + 1_200);
  });
  it("概算が多すぎた場合は還付分を今年度の概算に充当する（0 未満にはしない）", () => {
    const over = annualRenewal(wages, rates, 1_100_000);
    expect(over.settlement).toBe(-67_500);
    expect(over.payable).toBe(1_032_500 - 67_500 + 1_200);
    const small = annualRenewal(
      { workersCompWages: 1_000_000, employmentWages: 0 },
      rates,
      5_000_000,
      { workersCompWages: 0, employmentWages: 0 },
    );
    expect(small.payable).toBe(Math.floor(1_000_000 * 0.00002));
  });
  it("今年度の見込みの賃金を別に渡せる", () => {
    const r = annualRenewal(wages, rates, 1_032_500, {
      workersCompWages: 30_000_000,
      employmentWages: 27_500_000,
    });
    expect(r.settlement).toBe(0);
    expect(r.newProvisional).toBe(90_000 + 426_250);
  });
  it("不正な料率は拒否する", () => {
    expect(() =>
      calcLaborInsurance(wages, { ...rates, workersComp: 1.5 }),
    ).toThrow(LaborInsuranceError);
    expect(() =>
      calcLaborInsurance(wages, { ...rates, employmentWorker: 0.02 }),
    ).toThrow("超えて");
    expect(() => annualRenewal(wages, rates, -1)).toThrow(LaborInsuranceError);
  });
});
