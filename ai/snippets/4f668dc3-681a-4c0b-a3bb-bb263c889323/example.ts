import { fifo, movingAverage, periodAverage, type Tx } from './inventoryCosting';

const txs: Tx[] = [
  { type: 'receipt', qty: 10, unitCost: 100 },
  { type: 'receipt', qty: 10, unitCost: 120 },
  { type: 'issue', qty: 15 },
];
console.log(fifo(txs)); // 払出原価 1,600（10×100 + 5×120）、期末 5 個・600
console.log(movingAverage(txs)); // 平均単価 110 → 払出原価 1,650、期末 550
console.log(periodAverage(txs)); // 総平均 110 → 同じ 1,650
