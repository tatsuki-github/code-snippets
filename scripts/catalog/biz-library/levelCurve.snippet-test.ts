import { describe, expect, it } from 'vitest';
import { CurveError, gainExp, needForNext, progressOf, totalForLevel, type Curve } from './levelCurve';

const power: Curve = { type: 'power', base: 100, exponent: 1, maxLevel: 5 }; // 100, 200, 300, 400
const table: Curve = { type: 'table', needs: [10, 20, 30] }; // 最大レベル 4

describe('levelCurve', () => {
  it('必要経験値: べき乗は base × level^exp、指数は base × growth^(level-1)、表はそのまま。最大レベルは Infinity', () => {
    expect([1, 2, 3, 4].map((l) => needForNext(l, power))).toEqual([100, 200, 300, 400]);
    expect(needForNext(5, power)).toBe(Infinity);
    expect([1, 2, 3].map((l) => needForNext(l, { type: 'exponential', base: 100, growth: 1.5, maxLevel: 9 }))).toEqual([100, 150, 225]);
    expect(needForNext(1, { type: 'power', base: 10, exponent: 1.5, maxLevel: 9 })).toBe(10);
    expect(needForNext(2, { type: 'power', base: 10, exponent: 1.5, maxLevel: 9 })).toBe(29); // 28.28 を切り上げ
    expect([1, 2, 3, 4].map((l) => needForNext(l, table))).toEqual([10, 20, 30, Infinity]);
  });
  it('累計: レベル n に必要な経験値', () => {
    expect([1, 2, 3, 4, 5].map((l) => totalForLevel(l, power))).toEqual([0, 100, 300, 600, 1000]);
  });
  it('進捗: 境界ちょうどで次のレベル、手前は 1 点足りない', () => {
    expect(progressOf(0, power)).toMatchObject({ level: 1, into: 0, need: 100, ratio: 0 });
    expect(progressOf(99, power)).toMatchObject({ level: 1, into: 99 });
    expect(progressOf(100, power)).toMatchObject({ level: 2, into: 0, need: 200 });
    expect(progressOf(250, power)).toMatchObject({ level: 2, into: 150, ratio: 0.75 });
    expect(progressOf(1000, power)).toMatchObject({ level: 5, maxed: true, ratio: 1 });
    expect(progressOf(999999, power)).toMatchObject({ level: 5, maxed: true });
  });
  it('累計とレベルは往復する（全レベル）', () => {
    for (let l = 1; l <= 5; l++) expect(progressOf(totalForLevel(l, power), power).level).toBe(l);
    for (let l = 1; l <= 4; l++) expect(progressOf(totalForLevel(l, table), table)).toMatchObject({ level: l, into: 0 });
  });
  it('経験値の加算: 一度に複数レベル上がる。上がったレベルの一覧', () => {
    const r = gainExp(90, 250, power); // 340 → レベル 3（累計 300）
    expect(r.after.level).toBe(3);
    expect(r.levelsGained).toEqual([2, 3]);
    expect(gainExp(0, 10, power).levelsGained).toEqual([]);
    expect(gainExp(900, 5000, power).levelsGained).toEqual([5]);
  });
  it('不正な入力は例外', () => {
    expect(() => needForNext(0, power)).toThrow(CurveError);
    expect(() => progressOf(-1, power)).toThrow(CurveError);
    expect(() => progressOf(Number.NaN, power)).toThrow(CurveError);
    expect(() => gainExp(0, -5, power)).toThrow(CurveError);
    expect(() => needForNext(1, { type: 'power', base: 0, exponent: 1, maxLevel: 5 })).toThrow(CurveError);
  });
});
