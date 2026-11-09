import { expand } from './recurrence';

const isOff = (d: string) => ['2026-11-23'].includes(d) || [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()); // 土日と 11/23(祝)
// 毎週 月・水の定例(11 月)
console.log(expand({ freq: 'weekly', byWeekday: [1, 3], start: '2026-11-02' }, { from: '2026-11-01', to: '2026-11-30' }));
// 隔週の火曜、5 回まで
console.log(expand({ freq: 'weekly', interval: 2, byWeekday: [2], start: '2026-11-03', count: 5 }, { from: '2026-11-01', to: '2027-03-31' }));
// 毎月 31 日(無い月は月末)、毎月第 2 火曜、毎月最終金曜
console.log(expand({ freq: 'monthly', byMonthDay: 31, start: '2026-10-31' }, { from: '2026-10-01', to: '2027-02-28' }));
console.log(expand({ freq: 'monthly', nth: 2, byWeekday: [2], start: '2026-11-01' }, { from: '2026-11-01', to: '2027-01-31' }));
console.log(expand({ freq: 'monthly', nth: -1, byWeekday: [5], start: '2026-11-01' }, { from: '2026-11-01', to: '2027-01-31' }));
// 休業日(11/23 祝)に当たった週の月曜は翌営業日にずらす
console.log(expand({ freq: 'weekly', byWeekday: [1], start: '2026-11-09' }, { from: '2026-11-01', to: '2026-11-30', isOff, onOff: 'next' })); // 11/09, 11/16, 11/24, 11/30
