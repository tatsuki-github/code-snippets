import { describe, expect, it } from 'vitest';
import { drawPrize, drawWinners, seedFrom, seededRandom } from './weightedLottery';

describe('weightedLottery', () => {
  it('同じシードなら同じ乱数列、違えば違う。0 以上 1 未満', () => {
    const a = seededRandom(1), b = seededRandom(1), c = seededRandom(2);
    const xs = Array.from({ length: 5 }, () => a());
    expect(xs).toEqual(Array.from({ length: 5 }, () => b()));
    expect(xs).not.toEqual(Array.from({ length: 5 }, () => c()));
    expect(Array.from({ length: 1000 }, () => a()).every((x) => x >= 0 && x < 1)).toBe(true);
    expect(seedFrom('abc')).toBe(seedFrom('abc'));
    expect(seedFrom('abc')).not.toBe(seedFrom('abd'));
  });
  it('当選者は重複せず人数どおり。応募者の並び順に依らず同じ結果', () => {
    const e = ['d', 'b', 'a', 'c', 'e'].map((id) => ({ id }));
    const w1 = drawWinners(e, 3, seededRandom(7));
    expect(new Set(w1).size).toBe(3);
    expect(drawWinners([...e].reverse(), 3, seededRandom(7))).toEqual(w1);
    expect(drawWinners(e, 10, seededRandom(7))).toHaveLength(5); // 応募者より多くは返さない
    expect(drawWinners(e, 0, seededRandom(7))).toEqual([]);
  });
  it('重みに比例して当たりやすい（重み 3 の人は 1 人当選で約 3/6 = 50%）', () => {
    const e = [{ id: 'a' }, { id: 'b', weight: 3 }, { id: 'c' }, { id: 'd' }];
    const rand = seededRandom(123);
    let hit = 0;
    const n = 20000;
    for (let i = 0; i < n; i++) if (drawWinners(e, 1, rand)[0] === 'b') hit++;
    expect(hit / n).toBeGreaterThan(0.47);
    expect(hit / n).toBeLessThan(0.53);
  });
  it('重みなしなら全員ほぼ同じ確率', () => {
    const e = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
    const rand = seededRandom(5);
    const count: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
    for (let i = 0; i < 20000; i++) for (const w of drawWinners(e, 2, rand)) count[w]!++;
    for (const v of Object.values(count)) expect(Math.abs(v / 20000 - 0.5)).toBeLessThan(0.02);
  });
  it('不正な入力は例外', () => {
    expect(() => drawWinners([{ id: 'a' }, { id: 'a' }], 1, seededRandom(1))).toThrow();
    expect(() => drawWinners([{ id: 'a', weight: 0 }], 1, seededRandom(1))).toThrow(RangeError);
    expect(() => drawWinners([{ id: 'a' }], -1, seededRandom(1))).toThrow(RangeError);
  });
  it('賞品: 確率どおりに出る。合計が 1 でなければ例外', () => {
    const prizes = [{ name: '1等', probability: 0.1 }, { name: '2等', probability: 0.2 }, { name: 'はずれ', probability: 0.7 }];
    const rand = seededRandom(9);
    const c: Record<string, number> = {};
    for (let i = 0; i < 30000; i++) { const p = drawPrize(prizes, rand); c[p] = (c[p] ?? 0) + 1; }
    expect(c['1等']! / 30000).toBeGreaterThan(0.09);
    expect(c['1等']! / 30000).toBeLessThan(0.11);
    expect(c['はずれ']! / 30000).toBeGreaterThan(0.68);
    expect(() => drawPrize([{ name: 'a', probability: 0.5 }], seededRandom(1))).toThrow(RangeError);
    expect(() => drawPrize([{ name: 'a', probability: -0.1 }, { name: 'b', probability: 1.1 }], seededRandom(1))).toThrow(RangeError);
    expect(drawPrize([{ name: 'only', probability: 1 }], () => 0.999999999)).toBe('only');
  });
});
