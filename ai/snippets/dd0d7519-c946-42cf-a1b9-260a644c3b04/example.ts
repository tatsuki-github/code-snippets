import { dueAfterInspection, dueStatus, nextDue, planWork } from './inspectionCycle';

console.log(nextDue('2026-11-30', '2026-11-10', 12)); // 期限内（前倒し）→ 前回の期限から数える: 2027-11-30
console.log(nextDue('2026-11-30', '2026-12-15', 12)); // 遅れた → 実施日から: 2027-12-15
console.log(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'C')); // C 判定は周期が半分: 2027-05-10
console.log(dueAfterInspection('2026-11-30', '2026-11-10', 12, 'S')); // 緊急は 14 日後に再点検: 2026-11-24
console.log(dueStatus('2026-11-30', '2026-11-09')); // { state: 'soon', daysUntil: 21 }
const isWorkday = (d: string) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay());
console.log(planWork([{ id: 'A橋', due: '2026-11-13' }, { id: 'B橋', due: '2026-11-13' }, { id: 'Cトンネル', due: '2026-11-13', load: 2 }], { from: '2026-11-09', capacityPerDay: 2, isWorkday, earlyDays: 7 }));
