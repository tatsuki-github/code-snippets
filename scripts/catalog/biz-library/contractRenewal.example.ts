import { checkRenewal, periodAt } from './contractRenewal';

// 2026-04-01 開始・12 か月・自動更新・終了の 30 日前までに通知
const contract = { start: '2026-04-01', termMonths: 12, autoRenew: true, noticeDays: 30 };
console.log(periodAt(contract, 0)); // { index: 0, start: '2026-04-01', end: '2027-03-31', noticeDeadline: '2027-03-01' }
console.log(checkRenewal(contract, '2027-02-10').status); // 'due-soon'（通知期限の 2027-03-01 まで 19 日。既定では 30 日前から知らせる）
console.log(checkRenewal(contract, '2027-03-02').renewsInto); // 通知期限を過ぎた → 次の期間（2027-04-01〜2028-03-31）に自動更新
