import { describe, expect, it } from 'vitest';
import { downsample, rollup } from './timeseriesRollup';

describe('timeseriesRollup', () => {
  it('時間幅ごとに集約: 件数・合計・平均・最小・最大・最初・最後', () => {
    const r = rollup([{ t: 0, v: 1 }, { t: 30, v: 5 }, { t: 59, v: 3 }, { t: 60, v: 10 }], 60);
    expect(r).toEqual([
      { start: 0, count: 3, sum: 9, avg: 3, min: 1, max: 5, first: 1, last: 3 },
      { start: 60, count: 1, sum: 10, avg: 10, min: 10, max: 10, first: 10, last: 10 },
    ]);
  });
  it('入力の並びは問わず、最初・最後は時刻順。NaN や無限大は無視', () => {
    const r = rollup([{ t: 30, v: 5 }, { t: 0, v: 1 }, { t: 10, v: Number.NaN }, { t: Number.POSITIVE_INFINITY, v: 1 }], 60);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ first: 1, last: 5, count: 2 });
  });
  it('負の時刻も正しく切り捨てる。offset で日境界をずらせる（日本時間 = +9 時間）', () => {
    expect(rollup([{ t: -1, v: 1 }], 60)[0]!.start).toBe(-60);
    const H = 3_600_000, D = 24 * H;
    const b = rollup([{ t: 14 * H, v: 1 }, { t: 16 * H, v: 2 }], D, { offsetMs: -9 * H }); // UTC 14:00 = JST 23:00、UTC 16:00 = JST 翌 01:00
    expect(b).toHaveLength(2);
    expect(b[0]!.start).toBe(-9 * H);
  });
  it('データの無い幅を空で埋める', () => {
    const r = rollup([{ t: 0, v: 1 }, { t: 180, v: 2 }], 60, { fillEmpty: true });
    expect(r.map((x) => x.count)).toEqual([1, 0, 0, 1]);
    expect(Number.isNaN(r[1]!.avg)).toBe(true);
  });
  it('間引き: 点数が threshold 以下ならそのまま。先頭と末尾は残り、点数ちょうど', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ t: i, v: Math.sin(i / 20) }));
    const d = downsample(pts, 50);
    expect(d).toHaveLength(50);
    expect(d[0]).toEqual(pts[0]);
    expect(d.at(-1)).toEqual(pts.at(-1));
    expect(downsample(pts.slice(0, 10), 50)).toHaveLength(10);
    expect(d.every((p, i) => i === 0 || p.t > d[i - 1]!.t)).toBe(true);
  });
  it('間引き: 孤立した山（スパイク）を落とさない', () => {
    const pts = Array.from({ length: 1000 }, (_, i) => ({ t: i, v: i === 537 ? 100 : 0 }));
    expect(downsample(pts, 30).some((p) => p.v === 100)).toBe(true);
    const valley = pts.map((p) => ({ ...p, v: p.t === 211 ? -50 : 0 }));
    expect(downsample(valley, 30).some((p) => p.v === -50)).toBe(true);
  });
  it('不正な入力は例外', () => {
    expect(() => rollup([], 0)).toThrow(RangeError);
    expect(() => downsample([], 1)).toThrow(RangeError);
    expect(downsample([], 5)).toEqual([]);
  });
});
