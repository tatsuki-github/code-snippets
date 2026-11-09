import { contactPlan, nextRecall, recallStatus } from './recallSchedule';

const isOpen = (d: string) => { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); return w !== 0 && w !== 4; }; // 日曜・木曜休診
console.log(nextRecall('2026-08-31', 6, isOpen)); // 2027-02-28 は日曜 → 翌月曜の 2027-03-01
console.log(recallStatus('2027-03-01', '2027-02-20')); // { state: 'remind', daysUntil: 9 }
console.log(contactPlan('2027-03-01', '2027-02-20', [])); // 今日から案内できる
console.log(contactPlan('2027-03-01', '2027-02-20', ['2027-02-18'])); // 前回の連絡の 14 日後 = 2027-03-04
