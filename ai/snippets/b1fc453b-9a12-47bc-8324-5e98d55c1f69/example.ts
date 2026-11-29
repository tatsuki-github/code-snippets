import { balance, dueToExpire, expiringSoon, expiryOf, reverse, spend, type Lot } from './pointLedger';

const rule = { months: 12, toMonthEnd: true }; // 付与から 12 か月後の月末まで有効
const lots: Lot[] = [
  { id: 'a', grantedOn: '2026-01-10', expiresOn: expiryOf('2026-01-10', rule), points: 500, remaining: 500 }, // 2027-01-31
  { id: 'b', grantedOn: '2026-06-01', expiresOn: expiryOf('2026-06-01', rule), points: 300, remaining: 300 }, // 2027-06-30
];
const r = spend(lots, 600, '2026-11-09');
if (r.ok) { console.log(r.allocations); /* a から 500、b から 100(期限の近いほうから) */ console.log(balance(r.lots, '2026-11-09')); /* 200 */ }
console.log(expiringSoon(lots, '2027-01-01', 60), dueToExpire(lots, '2027-02-01'));
// 返品: 使った後のロット（r.lots）に対して、使ったポイントを戻す。ロット a は 2027-01-31 に失効済みなので、新しい有効期限のロットで戻る
if (r.ok) console.log(reverse(r.lots, [{ lotId: 'a', points: 100 }], '2027-02-15', { expired: 'renew', rule, newLotId: 'r1' }).renewed); // 100
