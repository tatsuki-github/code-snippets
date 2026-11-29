import { describe, expect, it } from "vitest";
import {
  OvertimeError,
  checkOvertime,
  type MonthHours,
} from "./overtimeLimits";

const mk = (hours: number[], holiday = 0): MonthHours[] =>
  hours.map((h, i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    overtime: h,
    holiday,
  }));
const kinds = (r: ReturnType<typeof checkOvertime>) =>
  r.violations.map((v) => v.kind);

describe("overtimeLimits", () => {
  it("45 時間ちょうどは違反ではなく、超えると月の原則の上限違反（特別条項で許される）", () => {
    expect(checkOvertime(mk([45, 45])).violations).toEqual([]);
    const r = checkOvertime(mk([46]));
    expect(kinds(r)).toEqual(["monthly-over-45"]);
    expect(r.violations[0]!.excusedBySpecialClause).toBe(true);
    expect(r.hardViolations).toEqual([]);
  });
  it("年 360 時間を超えると原則の年の上限違反", () => {
    expect(kinds(checkOvertime(mk(Array(12).fill(31))))).toContain(
      "yearly-over-360",
    ); // 372
    expect(kinds(checkOvertime(mk(Array(12).fill(30))))).not.toContain(
      "yearly-over-360",
    ); // 360
  });
  it("時間外＋休日が 100 時間以上は特別条項があっても違反（99.9 は可）", () => {
    const r = checkOvertime(mk([80], 20));
    expect(r.hardViolations.map((v) => v.kind)).toContain("special-month-100");
    expect(
      checkOvertime(mk([80], 19.9)).hardViolations.map((v) => v.kind),
    ).not.toContain("special-month-100");
  });
  it("休日労働は 45 時間・年 720 時間には数えないが、100 時間・平均 80 時間には数える", () => {
    const r = checkOvertime(mk([40], 30)); // 時間外 40 → 45 以内、合計 70 < 100
    expect(r.violations).toEqual([]);
    const avg = checkOvertime(mk([60, 60], 30)); // 合計 90・平均 90 > 80、単月は 100 未満
    expect(avg.hardViolations.map((v) => v.kind)).toEqual([
      "special-average-80",
    ]);
  });
  it("2〜6 か月のどの区間でも平均 80 時間を超えたら違反", () => {
    const r = checkOvertime(mk([70, 95, 75, 20])); // 70+95=165/2=82.5
    expect(
      r.hardViolations.some(
        (v) => v.kind === "special-average-80" && v.month === "2026-02",
      ),
    ).toBe(true);
    expect(checkOvertime(mk([80, 80, 80])).hardViolations).toEqual([]);
  });
  it("45 時間超の月が年 7 回以上、年 720 時間超は特別条項があっても違反", () => {
    expect(checkOvertime(mk(Array(6).fill(60))).hardViolations).toEqual([]);
    expect(
      checkOvertime(mk(Array(7).fill(50))).hardViolations.map((v) => v.kind),
    ).toContain("special-months-count");
    expect(
      checkOvertime(mk(Array(12).fill(61))).hardViolations.map((v) => v.kind),
    ).toContain("special-yearly"); // 732
  });
  it("不正な入力は拒否する", () => {
    expect(() => checkOvertime([])).toThrow(OvertimeError);
    expect(() => checkOvertime(mk(Array(13).fill(1)))).toThrow(OvertimeError);
    expect(() => checkOvertime(mk([-1]))).toThrow(OvertimeError);
  });
});
