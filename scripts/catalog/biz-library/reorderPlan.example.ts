import { demandStats, replenish, zForServiceLevel } from './reorderPlan';

console.log(zForServiceLevel(0.95).toFixed(3)); // 1.645
const d = demandStats([12, 8, 0, 15, 10, 9, 11]); // 0 の日も含める
const r = replenish({ onHand: 40, onOrder: 0, ...d, leadDays: 3, reviewDays: 1, serviceLevel: 0.95, moq: 24, lot: 12 });
console.log(r); // 発注点を割っていれば shouldOrder と、12 個単位の qty
