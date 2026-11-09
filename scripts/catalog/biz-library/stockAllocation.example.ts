import { allocate, compareLocation, minRemainingDaysFor, type Lot } from './stockAllocation';

const lots: Lot[] = [
  { lotId: 'L1', sku: 'TEA-500', qty: 30, location: 'A-02-01', receivedOn: '2026-10-01', expiresOn: '2026-12-01' },
  { lotId: 'L2', sku: 'TEA-500', qty: 100, location: 'A-10-03', receivedOn: '2026-10-20', expiresOn: '2027-04-30' },
  { lotId: 'L3', sku: 'TEA-500', qty: 50, location: 'B-01-01', receivedOn: '2026-11-01', expiresOn: '2027-05-31' },
];
// 賞味期限 180 日の商品は、1/3 ルールで残り 120 日以上のロットだけ出荷できる
const minRemainingDays = minRemainingDaysFor(180);
// 出荷先 X には前回 2027-05-31 のロットを出したので、それより古いロットは出せない(日付の逆転防止)
const r = allocate(lots, [
  { lineId: 'o1-1', sku: 'TEA-500', qty: 40, minRemainingDays },
  { lineId: 'o2-1', sku: 'TEA-500', qty: 10, notOlderThan: '2027-05-31' },
], { strategy: 'FEFO', today: '2026-11-09' });
console.log(r.allocations); // o1-1: L2 40(L1 は残り 22 日で除外) / o2-1: L3 10
console.log(r.shortages); // []
console.log(r.allocations.map((a) => a.location).sort(compareLocation)); // ピッキングの巡回順: A-10-03, B-01-01
