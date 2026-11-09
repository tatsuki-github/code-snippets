import { canChange, scheduleDate, shipDate, tierDiscount, upcoming } from './subscriptionCycle';

const isShippable = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay() !== 0; // 日曜は出荷なし
const plan = { anchor: '2026-01-31', every: 1, unit: 'month' as const };
console.log([0, 1, 2].map((k) => scheduleDate(plan, k))); // 01-31, 02-28, 03-31（2 月に寄せた日付が以降をずらさない）
console.log(shipDate('2026-02-28', isShippable)); // 2/28 は土曜なのでそのまま。日曜なら翌日
console.log(upcoming(plan, '2026-02-01', 3, { isShippable, skipped: ['2026-03-31'] }).map((u) => `${u.nominal}→${u.ship} ${u.status}`));
console.log(canChange('2026-03-02', '2026-02-27', { cutoffDays: 3, isShippable })); // 出荷の 3 出荷日前（日曜をはさむ）が締切
console.log(tierDiscount(1, [{ from: 1, pct: 10 }, { from: 4, pct: 15 }]), tierDiscount(5, [{ from: 1, pct: 10 }, { from: 4, pct: 15 }])); // 10, 15
