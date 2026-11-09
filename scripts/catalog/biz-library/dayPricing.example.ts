import { categoryOf, passUsable, rankOf, ticketPrice, type Calendar, type PriceTable } from './dayPricing';

const cal: Calendar = {
  weekdayRank: 'low', weekendRank: 'normal', holidayRank: 'high',
  seasons: [{ from: '2026-12-26', to: '2027-01-03', rank: 'peak' }], // 年末年始
  isHoliday: (d) => d === '2026-11-23', overrides: { '2026-12-24': 'high' },
};
const table: PriceTable = { low: { adult: 7400, child: 4400, senior: 6800, infant: 0 }, normal: { adult: 7900, child: 4700, senior: 7300, infant: 0 }, high: { adult: 8400, child: 5000, senior: 7800, infant: 0 }, peak: { adult: 8900, child: 5300, senior: 8300, infant: 0 } };
console.log(rankOf('2026-11-09', cal), rankOf('2026-11-23', cal), rankOf('2026-12-31', cal)); // low high peak
console.log(categoryOf('2014-11-10', '2026-11-09')); // 12 歳の誕生日の前日(11/9)に 12 歳になるので adult。11/8 までは child
console.log(ticketPrice('2026-12-31', 'adult', cal, table, { purchasedOn: '2026-11-09', advance: [{ daysBefore: 30, pct: 10 }, { daysBefore: 7, pct: 5 }] })); // 8,900 → 10% 引き → 8,010
console.log(passUsable('2026-12-31', cal, ['peak'])); // { usable: false, rank: 'peak' }
