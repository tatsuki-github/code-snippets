import { describe, expect, it } from "vitest";
import {
  AvailabilityError,
  allowedDowntimeMinutes,
  availabilityFromDowntime,
  downtimeMinutes,
  nines,
  parallel,
  serial,
  slaReport,
} from "./availabilityMath";

const MONTH = 30 * 24 * 60;
const MIN = 60_000;

describe("availabilityMath", () => {
  it("稼働率と許容ダウンタイム: 99.9% で 30 日 = 43.2 分", () => {
    expect(allowedDowntimeMinutes(0.999, MONTH)).toBe(43.2);
    expect(allowedDowntimeMinutes(0.9999, MONTH)).toBe(4.32);
    expect(allowedDowntimeMinutes(1, MONTH)).toBe(0);
    expect(availabilityFromDowntime(43.2, MONTH)).toBeCloseTo(0.999, 10);
    expect(availabilityFromDowntime(MONTH * 2, MONTH)).toBe(0);
  });
  it("9 の数", () => {
    expect(nines(3)).toBeCloseTo(0.999, 12);
    expect(nines(5)).toBeCloseTo(0.99999, 12);
    expect(() => nines(0)).toThrow(AvailabilityError);
  });
  it("直列は積（下がる）、並列は冗長で上がる", () => {
    expect(serial([0.999, 0.9995])).toBeCloseTo(0.9985005, 10);
    expect(parallel([0.99, 0.99])).toBeCloseTo(0.9999, 10);
    expect(parallel([0.9])).toBeCloseTo(0.9, 12);
    expect(() => parallel([])).toThrow(AvailabilityError);
    expect(() => serial([99.9])).toThrow("0〜1");
  });
  it("障害の記録: 重なる障害は和集合、期間外は切り取り、除外の停止は数えない", () => {
    const ps = 1_000 * MIN;
    const pe = ps + MONTH * MIN;
    const outages = [
      { start: ps + 10 * MIN, end: ps + 30 * MIN }, // 20 分
      { start: ps + 20 * MIN, end: ps + 40 * MIN }, // 重なり: 合わせて 30 分
      { start: ps - 100 * MIN, end: ps + 5 * MIN }, // 期間前から: 5 分だけ
      { start: ps + 100 * MIN, end: ps + 200 * MIN, excluded: true }, // 計画メンテ
    ];
    expect(downtimeMinutes(outages, ps, pe)).toBe(35);
  });
  it("SLA レポート: 達成・残りの許容停止時間（超過なら負）", () => {
    const ps = Date.UTC(2026, 3, 1);
    const pe = ps + MONTH * MIN;
    const ok = slaReport([{ start: ps, end: ps + 30 * MIN }], ps, pe, 0.999);
    expect(ok).toMatchObject({
      met: true,
      downtimeMinutes: 30,
      budgetRemainingMinutes: 13.2,
    });
    const ng = slaReport([{ start: ps, end: ps + 60 * MIN }], ps, pe, 0.999);
    expect(ng.met).toBe(false);
    expect(ng.budgetRemainingMinutes).toBe(-16.8);
  });
  it("不正な入力は拒否する", () => {
    expect(() => allowedDowntimeMinutes(1.5, MONTH)).toThrow(AvailabilityError);
    expect(() => allowedDowntimeMinutes(0.9, 0)).toThrow(AvailabilityError);
    expect(() => downtimeMinutes([], 10, 5)).toThrow(AvailabilityError);
    expect(() => downtimeMinutes([{ start: 5, end: 1 }], 0, 10)).toThrow(
      AvailabilityError,
    );
  });
});
