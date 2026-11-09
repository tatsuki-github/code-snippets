import { calcOee, mergeIntervals, minutesOf, paretoLosses, plannedMinutes } from './oee';

const shift = { start: '2026-11-09T08:00:00+09:00', end: '2026-11-09T17:00:00+09:00' };
const planned = plannedMinutes(shift, [{ start: '2026-11-09T12:00:00+09:00', end: '2026-11-09T13:00:00+09:00' }]); // 昼休みを引いて 480 分
const down = mergeIntervals([{ start: '2026-11-09T09:00:00+09:00', end: '2026-11-09T09:30:00+09:00' }, { start: '2026-11-09T09:20:00+09:00', end: '2026-11-09T10:00:00+09:00' }], shift); // 重なる停止は 1 つに
console.log(planned, minutesOf(down)); // 480 60
console.log(calcOee({ plannedMin: planned, downtimeMin: minutesOf(down), idealCycleSec: 30, totalCount: 700, goodCount: 665 })); // 稼働率 0.875 性能 0.8333 良品率 0.95 → OEE 0.6927
console.log(paretoLosses([{ reason: '段取り替え', minutes: 40 }, { reason: '故障', minutes: 60 }, { reason: '段取り替え', minutes: 20 }]));
