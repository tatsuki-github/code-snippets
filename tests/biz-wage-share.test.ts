import { describe, expect, it } from 'vitest';
import { averageMonthlyWage, distributeWages } from '../scripts/catalog/biz-library/wageShare';

const amounts = (r: ReturnType<typeof distributeWages>) => Object.fromEntries(r.shares.map((s) => [s.id, s.amount]));
const total = (r: ReturnType<typeof distributeWages>) => r.shares.reduce((s, x) => s + x.amount, 0);

describe('distributeWages', () => {
  it('作業時間に比例し、合計がちょうどプールに一致する', () => {
    const r = distributeWages(10000, [{ id: 'A', minutes: 600 }, { id: 'B', minutes: 300 }, { id: 'C', minutes: 100 }]);
    expect(amounts(r)).toEqual({ A: 6000, B: 3000, C: 1000 });
    const odd = distributeWages(10000, [{ id: 'A', minutes: 1 }, { id: 'B', minutes: 1 }, { id: 'C', minutes: 1 }]);
    expect(total(odd)).toBe(10000);
    expect(amounts(odd)).toEqual({ A: 3334, B: 3333, C: 3333 }); // 端数は余りの大きい順、同じなら id 順
    expect(odd).toMatchObject({ shortfall: 0, carryover: 0, floored: [] });
  });
  it('最低額: 満たない人は最低額に引き上げ、他の人から比例で減らす。合計は変わらない', () => {
    const r = distributeWages(52000, [{ id: 'A', minutes: 9600 }, { id: 'B', minutes: 4800 }, { id: 'C', minutes: 300 }], { floor: 3000 });
    expect(amounts(r).C).toBe(3000);
    expect(total(r)).toBe(52000);
    expect(amounts(r)).toEqual({ A: 32667, B: 16333, C: 3000 });
    expect(r.floored).toEqual(['C']);
  });
  it('引き上げで新たに最低額を割る人が出る場合は繰り返す', () => {
    // 3 人: 1000 : 20 : 5 分。プール 9000、最低 3000 → 全員が最低額で合計ちょうど
    const exact = distributeWages(9000, [{ id: 'A', minutes: 1000 }, { id: 'B', minutes: 20 }, { id: 'C', minutes: 5 }], { floor: 3000 });
    expect(amounts(exact)).toEqual({ A: 3000, B: 3000, C: 3000 });
    // プール 10000: B, C を最低額にしたあとの残り 4000 が A
    const r = distributeWages(10000, [{ id: 'A', minutes: 1000 }, { id: 'B', minutes: 20 }, { id: 'C', minutes: 5 }], { floor: 3000 });
    expect(amounts(r)).toEqual({ A: 4000, B: 3000, C: 3000 });
    // 段階的: 最初の按分では B だけが最低額を割り、引き上げ後の按分で C も割る
    const stage = distributeWages(20000, [{ id: 'A', minutes: 1000 }, { id: 'B', minutes: 100 }, { id: 'C', minutes: 140 }, { id: 'D', minutes: 120 }], { floor: 1500 });
    expect(total(stage)).toBe(20000);
    for (const s of stage.shares) expect(s.amount).toBeGreaterThanOrEqual(1500);
  });
  it('プールが全員の最低額に足りなければ全員を最低額にして、足りない額を返す', () => {
    const r = distributeWages(5000, [{ id: 'A', minutes: 100 }, { id: 'B', minutes: 100 }], { floor: 3000 });
    expect(amounts(r)).toEqual({ A: 3000, B: 3000 });
    expect(r.shortfall).toBe(1000);
    expect(r.floored).toEqual(['A', 'B']);
  });
  it('作業時間 0 の人には配らず、最低額も対象外。全員 0 ならプールは繰り越し', () => {
    const r = distributeWages(6000, [{ id: 'A', minutes: 100 }, { id: 'Z', minutes: 0 }], { floor: 3000 });
    expect(amounts(r)).toEqual({ A: 6000, Z: 0 });
    expect(distributeWages(6000, [{ id: 'Z', minutes: 0 }])).toMatchObject({ carryover: 6000, shortfall: 0 });
    expect(distributeWages(6000, [])).toMatchObject({ shares: [], carryover: 6000 });
  });
  it('支払い単位: 10 円単位。単位に満たない端数は繰り越す', () => {
    const r = distributeWages(10005, [{ id: 'A', minutes: 1 }, { id: 'B', minutes: 2 }], { unit: 10 });
    expect(r.carryover).toBe(5);
    expect(total(r)).toBe(10000);
    for (const s of r.shares) expect(s.amount % 10).toBe(0);
    expect(amounts(r)).toEqual({ A: 3330, B: 6670 });
    expect(() => distributeWages(100, [{ id: 'A', minutes: 1 }], { unit: 10, floor: 15 })).toThrow(RangeError);
  });
  it('入力の順に左右されない。異常系は例外', () => {
    const ws = [{ id: 'A', minutes: 7 }, { id: 'B', minutes: 7 }, { id: 'C', minutes: 7 }];
    expect(distributeWages(100, [...ws].reverse())).toEqual(distributeWages(100, ws));
    expect(() => distributeWages(-1, ws)).toThrow(RangeError);
    expect(() => distributeWages(1.5, ws)).toThrow(RangeError);
    expect(() => distributeWages(100, [{ id: 'A', minutes: -1 }])).toThrow(RangeError);
    expect(() => distributeWages(100, [{ id: 'A', minutes: 1 }, { id: 'A', minutes: 1 }])).toThrow('duplicate');
    expect(() => distributeWages(100, ws, { unit: 0 })).toThrow(RangeError);
  });
  it('大きな金額でも合計が一致する', () => {
    const ws = Array.from({ length: 37 }, (_, i) => ({ id: `w${String(i).padStart(2, '0')}`, minutes: 1 + ((i * 7919) % 5000) }));
    const r = distributeWages(98_765_431, ws, { floor: 3000 });
    expect(total(r)).toBe(98_765_431);
  });
});

describe('averageMonthlyWage', () => {
  it('年間の工賃総額 ÷ 延べ利用者数(月ごとの人数の合計)。切り捨て', () => {
    expect(averageMonthlyWage(1_200_000, [20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20])).toBe(5000);
    expect(averageMonthlyWage(100, [3])).toBe(33);
    expect(averageMonthlyWage(100, [0, 0])).toBe(0);
    expect(() => averageMonthlyWage(-1, [1])).toThrow(RangeError);
    expect(() => averageMonthlyWage(1, [1.5])).toThrow(RangeError);
  });
});
