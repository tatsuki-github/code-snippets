import { alignedPrior, growth, missingDays, rollup } from './periodCompare';

console.log(alignedPrior('2026-11-09', 'yoy-weekday'), alignedPrior('2026-11-09', 'yoy-date')); // 2025-11-10(同じ月曜) と 2025-11-09(日曜)
console.log(growth(1200, 1000), growth(500, 0)); // { diff: 200, pct: 20 } と { diff: 500, pct: null }
console.log(rollup([{ date: '2026-11-02', value: 10 }, { date: '2026-11-04', value: 20 }, { date: '2026-11-09', value: 5 }], 'week').map((b) => `${b.key}:${b.total}`)); // 11-02 週 30、11-09 週 5
console.log(missingDays(['2026-11-02', '2026-11-04'], '2026-11-02', '2026-11-06', (d) => new Date(d).getUTCDay() % 6 !== 0)); // 11-03, 11-05, 11-06
