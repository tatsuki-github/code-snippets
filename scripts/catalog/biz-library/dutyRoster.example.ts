import { canAssign, checkRoster } from './dutyRoster';

const rules = { minRestMin: 11 * 60, maxConsecutiveDays: 6, windows: [{ days: 28, maxMin: 100 * 60 }] };
const existing = [{ id: 'd1', start: '2026-11-09T06:00:00+09:00', end: '2026-11-09T14:00:00+09:00' }];
// 同じ日の夜にもう 1 勤務 → 休息が 4 時間しかない
console.log(canAssign(existing, { id: 'd2', start: '2026-11-09T18:00:00+09:00', end: '2026-11-10T02:00:00+09:00' }, rules).violations[0]?.message);
console.log(checkRoster(existing, rules)); // []
