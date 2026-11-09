import { describe, expect, it } from 'vitest';
import { demandStats, eoq, replenish, safetyStock, zForServiceLevel } from '../scripts/catalog/biz-library/reorderPlan';

describe('zForServiceLevel', () => {
  it('よく使う値と対称性、端の値', () => {
    expect(zForServiceLevel(0.5)).toBeCloseTo(0, 9);
    expect(zForServiceLevel(0.9)).toBeCloseTo(1.2815515655, 6);
    expect(zForServiceLevel(0.95)).toBeCloseTo(1.6448536270, 6);
    expect(zForServiceLevel(0.99)).toBeCloseTo(2.3263478740, 6);
    expect(zForServiceLevel(0.999)).toBeCloseTo(3.0902323062, 6);
    expect(zForServiceLevel(0.1)).toBeCloseTo(-zForServiceLevel(0.9), 9);
    expect(zForServiceLevel(0.001)).toBeCloseTo(-3.0902323062, 6);
    expect(() => zForServiceLevel(1)).toThrow(RangeError);
    expect(() => zForServiceLevel(0)).toThrow(RangeError);
    expect(() => zForServiceLevel(NaN)).toThrow(RangeError);
  });
});

describe('demandStats / safetyStock', () => {
  it('0 の日も含めて平均と不偏標準偏差', () => {
    const s = demandStats([10, 0, 10, 0]);
    expect(s.mean).toBe(5);
    expect(s.sd).toBeCloseTo(Math.sqrt(100 / 3), 10);
    expect(demandStats([7])).toEqual({ mean: 7, sd: 0, days: 1 });
    expect(() => demandStats([])).toThrow(RangeError);
    expect(() => demandStats([1, -1])).toThrow(RangeError);
    expect(() => demandStats([1, NaN])).toThrow(RangeError);
  });
  it('安全在庫 = z × σ × √(L+R)。リードタイムのばらつきが加わる', () => {
    expect(safetyStock({ sd: 4, mean: 10, leadDays: 9, serviceLevel: 0.95 })).toBeCloseTo(1.6448536 * 4 * 3, 5);
    expect(safetyStock({ sd: 4, mean: 10, leadDays: 4, reviewDays: 5, serviceLevel: 0.95 })).toBeCloseTo(1.6448536 * 4 * 3, 5);
    expect(safetyStock({ sd: 0, mean: 10, leadDays: 4, serviceLevel: 0.95, leadSd: 1 })).toBeCloseTo(1.6448536 * 10, 5);
    expect(() => safetyStock({ sd: 1, mean: 1, leadDays: 0, serviceLevel: 0.95 })).toThrow(RangeError);
    expect(() => safetyStock({ sd: -1, mean: 1, leadDays: 1, serviceLevel: 0.95 })).toThrow(RangeError);
  });
});

describe('replenish', () => {
  const base = { mean: 10, sd: 0, leadDays: 3, reviewDays: 1, serviceLevel: 0.95 };
  it('安全在庫 0: 発注点 = 平均 × リードタイム、発注up-to = 平均 × (L + R)。発注点以下で発注', () => {
    expect(replenish({ ...base, onHand: 31, onOrder: 0 })).toMatchObject({ shouldOrder: false, qty: 0, reorderPoint: 30, orderUpTo: 40, position: 31 });
    expect(replenish({ ...base, onHand: 30, onOrder: 0 })).toMatchObject({ shouldOrder: true, qty: 10 });
    expect(replenish({ ...base, onHand: 5, onOrder: 0 })).toMatchObject({ shouldOrder: true, qty: 35 });
  });
  it('発注済み(未入荷)は数える。欠品中の注文は引く。毎日同じ発注を重ねない', () => {
    expect(replenish({ ...base, onHand: 5, onOrder: 35 }).shouldOrder).toBe(false);
    expect(replenish({ ...base, onHand: 5, onOrder: 35, backordered: 20 })).toMatchObject({ shouldOrder: true, qty: 20 });
    expect(() => replenish({ ...base, onHand: -1, onOrder: 0 })).toThrow(RangeError);
  });
  it('ロット単位に切り上げ、MOQ を満たす', () => {
    expect(replenish({ ...base, onHand: 5, onOrder: 0, lot: 12 }).qty).toBe(36); // 35 → 36
    expect(replenish({ ...base, onHand: 30, onOrder: 0, lot: 12 }).qty).toBe(12); // 10 → 12
    expect(replenish({ ...base, onHand: 30, onOrder: 0, lot: 12, moq: 48 }).qty).toBe(48);
    expect(replenish({ ...base, onHand: 30, onOrder: 0, lot: 10, moq: 25 }).qty).toBe(30); // MOQ 25 → ロットで 30
    expect(replenish({ ...base, onHand: 5, onOrder: 0, lot: 7 }).qty).toBe(35); // 35 は 7 の倍数、浮動小数の誤差で 42 にならない
  });
  it('最大在庫: 超える分は切り下げ。MOQ を割るなら発注しない', () => {
    expect(replenish({ ...base, onHand: 5, onOrder: 0, maxStock: 30 })).toMatchObject({ shouldOrder: true, qty: 25, blockedBy: 'max_stock' });
    expect(replenish({ ...base, onHand: 5, onOrder: 0, maxStock: 30, lot: 12 })).toMatchObject({ qty: 24, blockedBy: 'max_stock' });
    expect(replenish({ ...base, onHand: 5, onOrder: 0, maxStock: 30, moq: 30 })).toMatchObject({ shouldOrder: false, qty: 0, blockedBy: 'max_stock' });
    expect(replenish({ ...base, onHand: 30, onOrder: 0, maxStock: 35, lot: 12 })).toMatchObject({ shouldOrder: false, qty: 0, blockedBy: 'max_stock' });
  });
  it('サービスレベルを上げると発注点が上がる。不正な入力は例外', () => {
    const lo = replenish({ ...base, sd: 4, serviceLevel: 0.9, onHand: 100, onOrder: 0 });
    const hi = replenish({ ...base, sd: 4, serviceLevel: 0.99, onHand: 100, onOrder: 0 });
    expect(hi.reorderPoint).toBeGreaterThan(lo.reorderPoint);
    expect(() => replenish({ ...base, onHand: 1, onOrder: 0, lot: 0 })).toThrow(RangeError);
    expect(() => replenish({ ...base, onHand: 1, onOrder: 0, moq: -1 })).toThrow(RangeError);
    expect(() => replenish({ ...base, onHand: 1, onOrder: 0, maxStock: -1 })).toThrow(RangeError);
  });
});

describe('eoq', () => {
  it('√(2DS/H)', () => {
    expect(eoq(1200, 50, 6)).toBeCloseTo(Math.sqrt(20000), 10);
    expect(eoq(0, 50, 6)).toBe(0);
    expect(() => eoq(1, 1, 0)).toThrow(RangeError);
  });
});
