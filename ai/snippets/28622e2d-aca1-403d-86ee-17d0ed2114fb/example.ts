import { applyWeeklyLimit, buildShifts, calcShift, closingPeriod, hhmm, summarizePeriod, type Punch } from './workHours';

const punches: Punch[] = [
  { kind: 'in', at: new Date('2030-03-04T09:00:00+09:00') },
  { kind: 'break_start', at: new Date('2030-03-04T12:00:00+09:00') },
  { kind: 'break_end', at: new Date('2030-03-04T13:00:00+09:00') },
  { kind: 'out', at: new Date('2030-03-04T23:00:00+09:00') },
];
const rule = { breakMinutes: 60, legalHolidayWeekday: 0 }; // 丸めなし・休憩打刻がない日は 60 分控除・日曜が法定休日
const { from, to } = closingPeriod('2030-03', 20); // 20 日締め: 2030-02-21〜2030-03-20
// 週40時間の判定のため、期間の前の週の月曜からの打刻を含めて渡し、期間内の日だけを集計する
const days = applyWeeklyLimit(buildShifts(punches).map((s) => calcShift(s, rule)));
const sum = summarizePeriod(days, from, to);
console.log(hhmm(sum.workMinutes), hhmm(sum.overtimeMinutes), hhmm(sum.nightMinutes)); // 12:00 4:00 1:00
