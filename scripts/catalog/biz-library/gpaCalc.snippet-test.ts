import { describe, expect, it } from "vitest";
import {
  GpaError,
  gradeFor,
  summarize,
  summarizeByTerm,
  type CourseResult,
} from "./gpaCalc";

describe("gpaCalc", () => {
  it("点数の境界（以上）で評定が決まる", () => {
    expect(gradeFor(90).label).toBe("秀");
    expect(gradeFor(89.9).label).toBe("優");
    expect(gradeFor(60).label).toBe("可");
    expect(gradeFor(59.9).label).toBe("不可");
    expect(gradeFor(0).points).toBe(0);
    expect(() => gradeFor(101)).toThrow(GpaError);
    expect(() => gradeFor(NaN)).toThrow(GpaError);
  });
  it("GPA は単位数で重み付けし、不可も分母に入れる。取得単位は合格のみ", () => {
    const r = summarize([
      { name: "a", credits: 2, score: 92 },
      { name: "b", credits: 1, score: 75 },
      { name: "c", credits: 2, score: 55 },
    ]);
    expect(r).toEqual({ gpa: 2, gradedCredits: 5, earnedCredits: 3 });
  });
  it("評価対象外（null）は分母にも取得単位にも入れず、全部対象外なら GPA は null", () => {
    expect(summarize([{ name: "a", credits: 2, score: null }])).toEqual({
      gpa: null,
      gradedCredits: 0,
      earnedCredits: 0,
    });
    expect(
      summarize([
        { name: "a", credits: 2, score: 80 },
        { name: "b", credits: 4, score: null },
      ]).gpa,
    ).toBe(3);
  });
  it("学期ごとと通算を出す", () => {
    const courses: CourseResult[] = [
      { name: "a", term: "2025-前期", credits: 2, score: 92 },
      { name: "b", term: "2025-前期", credits: 1, score: 75 },
      { name: "c", term: "2025-後期", credits: 2, score: 55 },
    ];
    const r = summarizeByTerm(courses);
    expect(Object.keys(r.terms)).toEqual(["2025-前期", "2025-後期"]);
    expect(r.terms["2025-前期"]!.gpa).toBe(3.33);
    expect(r.total.gpa).toBe(2);
  });
  it("評定の表と桁数を差し替えられる（例: 60 点未満は F、GPA は小数 1 桁）", () => {
    const bands = [
      { minScore: 80, label: "A", points: 4, passing: true },
      { minScore: 0, label: "F", points: 0, passing: false },
    ];
    expect(gradeFor(85, bands).label).toBe("A");
    expect(
      summarize(
        [
          { name: "a", credits: 1, score: 85 },
          { name: "b", credits: 2, score: 10 },
        ],
        { bands, digits: 1 },
      ).gpa,
    ).toBe(1.3);
    expect(() =>
      gradeFor(50, [{ minScore: 80, label: "A", points: 4, passing: true }]),
    ).toThrow("0 点");
  });
  it("単位数が正でなければ拒否する", () => {
    expect(() => summarize([{ name: "x", credits: 0, score: 80 }])).toThrow(
      GpaError,
    );
  });
});
