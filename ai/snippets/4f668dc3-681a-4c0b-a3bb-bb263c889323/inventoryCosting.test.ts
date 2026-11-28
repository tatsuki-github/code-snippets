import { describe, expect, it } from 'vitest';
import { CostingError, fifo, movingAverage, periodAverage, type Tx } from './inventoryCosting';

const base: Tx[] = [{ type: 'receipt', qty: 10, unitCost: 100 }, { type: 'receipt', qty: 10, unitCost: 120 }, { type: 'issue', qty: 15 }];

describe('inventoryCosting', () => {
  it('先入先出: 10×100 + 5×120 = 1,600、期末 5 個 600', () => {
    expect(fifo(base)).toEqual({ issues: [{ qty: 15, cost: 1600 }], cogs: 1600, endingQty: 5, endingValue: 600 });
  });
  it('移動平均: 平均 110 → 15×110 = 1,650、期末 550', () => {
    expect(movingAverage(base)).toEqual({ issues: [{ qty: 15, cost: 1650 }], cogs: 1650, endingQty: 5, endingValue: 550 });
  });
  it('移動平均: 受入のたびに平均を出し直す（端数は払出で丸め、合計は合う）', () => {
    const r = movingAverage([...base, { type: 'receipt', qty: 10, unitCost: 130 }, { type: 'issue', qty: 5 }]);
    // 在庫 5 個・550 + 10 個・1,300 = 15 個・1,850。払出 5 個 = 1,850×5/15 = 616.67 → 617。期末 10 個・1,233
    expect(r.issues[1]).toEqual({ qty: 5, cost: 617 });
    expect(r).toMatchObject({ endingQty: 10, endingValue: 1233 });
    expect(r.cogs + r.endingValue).toBe(1000 + 1200 + 1300); // 受入総額 = 払出原価 + 期末
  });
  it('総平均: 期間の平均単価 110 で評価。受入の前の払出も同じ単価（順序を問わない）', () => {
    expect(periodAverage(base)).toMatchObject({ cogs: 1650, endingQty: 5, endingValue: 550 });
    const r = periodAverage([{ type: 'receipt', qty: 10, unitCost: 100 }, { type: 'issue', qty: 5 }, { type: 'receipt', qty: 10, unitCost: 120 }, { type: 'issue', qty: 10 }]);
    expect(r.cogs).toBe(1650);
    expect(r.cogs + r.endingValue).toBe(2200);
  });
  it('期首残高を渡せる。どの方式でも「払出原価 + 期末 = 受入総額」', () => {
    const opening = { qty: 5, unitCost: 90 };
    for (const f of [fifo, movingAverage, periodAverage]) {
      const r = f(base, opening);
      expect(r.cogs + r.endingValue).toBe(450 + 1000 + 1200);
      expect(r.endingQty).toBe(10);
    }
    expect(fifo(base, opening).cogs).toBe(450 + 1000); // 15 個払出 = 期首 5×90 + 次の 10×100
  });
  it('全量払出で期末が 0 になり、端数が残らない', () => {
    const t: Tx[] = [{ type: 'receipt', qty: 3, unitCost: 100 }, { type: 'receipt', qty: 4, unitCost: 101 }, { type: 'issue', qty: 7 }];
    for (const f of [fifo, movingAverage, periodAverage]) expect(f(t)).toMatchObject({ endingQty: 0, endingValue: 0, cogs: 704 });
  });
  it('在庫不足・不正な数量・単価は例外', () => {
    for (const f of [fifo, movingAverage, periodAverage]) {
      expect(() => f([{ type: 'receipt', qty: 1, unitCost: 1 }, { type: 'issue', qty: 2 }])).toThrow(CostingError);
      expect(() => f([{ type: 'receipt', qty: 0, unitCost: 1 }])).toThrow(CostingError);
      expect(() => f([{ type: 'receipt', qty: 1.5, unitCost: 1 }])).toThrow(CostingError);
      expect(() => f([{ type: 'receipt', qty: 1, unitCost: -1 }])).toThrow(CostingError);
    }
  });
});
