import { describe, expect, it } from "vitest";
import {
  ForecastError,
  burndown,
  forecastSprints,
  sprintCapacity,
  velocityStats,
} from "./sprintForecast";

describe("sprintForecast", () => {
  it("ベロシティの平均・中央値・最小・最大・直近の平均", () => {
    const s = velocityStats([21, 18, 24, 20, 23]);
    expect(s).toMatchObject({ median: 21, min: 18, max: 24 });
    expect(s.mean).toBeCloseTo(21.2, 10);
    expect(s.recentMean).toBeCloseTo((24 + 20 + 23) / 3, 10);
    expect(velocityStats([10, 20]).median).toBe(15);
    expect(() => velocityStats([])).toThrow(ForecastError);
    expect(() => velocityStats([-1])).toThrow(ForecastError);
  });
  it("残りのポイントが終わるスプリント数を、楽観・標準・悲観で切り上げ", () => {
    expect(forecastSprints(100, [21, 18, 24, 20, 23])).toEqual({
      optimistic: 5,
      expected: 5,
      pessimistic: 6,
    });
    expect(forecastSprints(0, [10])).toEqual({
      optimistic: 0,
      expected: 0,
      pessimistic: 0,
    });
  });
  it("ベロシティが 0 の見積りは終わらない（null）", () => {
    expect(forecastSprints(10, [0, 0, 5])).toEqual({
      optimistic: 2,
      expected: 6,
      pessimistic: null,
    });
  });
  it("キャパシティ = 人日 × 集中率 × 1 人日あたりのポイント", () => {
    expect(
      sprintCapacity({ memberDays: [10, 10, 8, 9], pointsPerPersonDay: 0.8 }),
    ).toBeCloseTo(20.7, 5); // 37 × 0.7 × 0.8 = 20.72
    expect(
      sprintCapacity({ memberDays: [10], focus: 1, pointsPerPersonDay: 1 }),
    ).toBe(10);
    expect(() =>
      sprintCapacity({ memberDays: [1], focus: 0, pointsPerPersonDay: 1 }),
    ).toThrow(ForecastError);
    expect(() =>
      sprintCapacity({ memberDays: [-1], pointsPerPersonDay: 1 }),
    ).toThrow(ForecastError);
  });
  it("バーンダウン: 理想線との差（正なら遅れ）。未来の日は実績なし", () => {
    const b = burndown(30, 10, [30, 28, 27, 22]);
    expect(b).toHaveLength(11);
    expect(b[0]).toEqual({ day: 0, ideal: 30, actual: 30, gap: 0 });
    expect(b[2]).toEqual({ day: 2, ideal: 24, actual: 27, gap: 3 });
    expect(b[3]).toEqual({ day: 3, ideal: 21, actual: 22, gap: 1 });
    expect(b[4]).toEqual({ day: 4, ideal: 18, actual: null, gap: null });
    expect(b[10]!.ideal).toBe(0);
    expect(() => burndown(10, 0, [])).toThrow(ForecastError);
    expect(() => burndown(10, 2, [1, 2, 3, 4])).toThrow(ForecastError);
  });
});
