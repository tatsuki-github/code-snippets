import { describe, expect, it } from 'vitest';
import { allocate, compareLocation, minRemainingDaysFor, type Lot } from '../scripts/catalog/biz-library/stockAllocation';

const L = (lotId: string, qty: number, expiresOn: string | null, receivedOn = '2026-10-01', location = 'A-01-01', sku = 'S'): Lot => ({ lotId, sku, qty, location, receivedOn, expiresOn });
const today = '2026-11-09';
const pick = (r: ReturnType<typeof allocate>) => r.allocations.map((a) => `${a.lineId}:${a.lotId}:${a.qty}`);

describe('stockAllocation', () => {
  it('FEFO: 賞味期限の早い順に、ロットをまたいで引き当てる。期限なしは最後', () => {
    const r = allocate([L('n', 100, null), L('b', 5, '2027-02-01'), L('a', 5, '2027-01-01')], [{ lineId: '1', sku: 'S', qty: 12 }], { today });
    expect(pick(r)).toEqual(['1:a:5', '1:b:5', '1:n:2']);
    expect(r.shortages).toEqual([]);
  });
  it('FIFO: 入荷の古い順。同じ順位はロケーションの自然順・ロット ID', () => {
    const lots = [L('x', 5, '2027-01-01', '2026-10-02'), L('y', 5, '2028-01-01', '2026-10-01', 'A-10-1'), L('z', 5, '2028-01-01', '2026-10-01', 'A-2-1')];
    expect(pick(allocate(lots, [{ lineId: '1', sku: 'S', qty: 15 }], { today, strategy: 'FIFO' }))).toEqual(['1:z:5', '1:y:5', '1:x:5']);
  });
  it('期限切れ・納品期限に満たない・前回より古いロットは使わず、不足に理由を付ける', () => {
    const lots = [L('old', 10, '2026-11-08'), L('short', 10, '2026-12-01'), L('mid', 10, '2027-03-01'), L('new', 3, '2027-06-01')];
    const r = allocate(lots, [{ lineId: '1', sku: 'S', qty: 10, minRemainingDays: 60, notOlderThan: '2027-04-01' }], { today });
    expect(pick(r)).toEqual(['1:new:3']);
    expect(r.shortages).toEqual([{ lineId: '1', sku: 'S', requested: 10, allocated: 3, short: 7, excluded: [
      { lotId: 'old', reason: 'expired', qty: 10 }, { lotId: 'short', reason: 'shelf_life', qty: 10 }, { lotId: 'mid', reason: 'older_than_last', qty: 10 },
    ] }]);
    // ロットを渡す順を変えても、除外の報告は同じ順(期限の早い順)
    expect(allocate([...lots].reverse(), [{ lineId: '1', sku: 'S', qty: 10, minRemainingDays: 60, notOlderThan: '2027-04-01' }], { today }).shortages[0]!.excluded.map((e) => e.lotId)).toEqual(['old', 'short', 'mid']);
    expect(allocate([L('today', 1, today)], [{ lineId: '1', sku: 'S', qty: 1 }], { today }).shortages).toEqual([]); // 当日まで有効
  });
  it('明細は渡した順に引き当て、同じロットを二重に使わない。別の SKU は混ぜない', () => {
    const r = allocate([L('a', 5, '2027-01-01'), L('b', 5, '2027-02-01'), L('t', 9, '2027-01-01', undefined, 'C-1', 'T')], [{ lineId: '1', sku: 'S', qty: 4 }, { lineId: '2', sku: 'S', qty: 4 }, { lineId: '3', sku: 'S', qty: 4 }], { today });
    expect(pick(r)).toEqual(['1:a:4', '2:a:1', '2:b:3', '3:b:2']);
    expect(r.shortages.map((s) => [s.lineId, s.short])).toEqual([['3', 2]]);
  });
  it('avoidSplit: 1 ロットで足りるなら分けない(順位が高くても足りないロットは飛ばす)', () => {
    const lots = [L('a', 3, '2027-01-01'), L('b', 10, '2027-02-01')];
    expect(pick(allocate(lots, [{ lineId: '1', sku: 'S', qty: 5 }], { today, avoidSplit: true }))).toEqual(['1:b:5']);
    expect(pick(allocate(lots, [{ lineId: '1', sku: 'S', qty: 12 }], { today, avoidSplit: true }))).toEqual(['1:a:3', '1:b:9']); // 1 ロットで足りなければ通常どおり
  });
  it('1/3 ルール: 180 日なら残り 120 日、90 日なら 60 日', () => {
    expect(minRemainingDaysFor(180)).toBe(120);
    expect(minRemainingDaysFor(90)).toBe(60);
    expect(minRemainingDaysFor(100, 1 / 2)).toBe(50);
    expect(minRemainingDaysFor(10)).toBe(7);
    expect(() => minRemainingDaysFor(0)).toThrow(RangeError);
    expect(() => minRemainingDaysFor(10, 0)).toThrow(RangeError);
  });
  it('不正な入力(ロット ID の重複・負の数量・実在しない日付)は例外。compareLocation は自然順', () => {
    expect(() => allocate([L('a', 1, null), L('a', 1, null)], [], { today })).toThrow(/duplicate/);
    expect(() => allocate([L('a', -1, null)], [], { today })).toThrow(RangeError);
    expect(() => allocate([L('a', 1, '2027-02-30')], [], { today })).toThrow(RangeError);
    expect(() => allocate([], [{ lineId: '1', sku: 'S', qty: 0 }], { today })).toThrow(RangeError);
    expect(['A-10-1', 'A-2-10', 'a-2-9', 'B-1-1'].sort(compareLocation)).toEqual(['a-2-9', 'A-2-10', 'A-10-1', 'B-1-1']);
  });
});
