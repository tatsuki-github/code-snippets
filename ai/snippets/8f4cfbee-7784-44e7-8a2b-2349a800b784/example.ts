import { apr, buildSchedule, revolvingSchedule } from './amortization';

const rows = buildSchedule({ principal: 120000, annualRate: 0.135, months: 12 });
console.log(rows[0], rows[11]); // 毎回ほぼ同じ額、最終回で残高 0
console.log(apr(120000, rows.map((r) => r.payment)).toFixed(4)); // 実質年率 ≒ 0.135
console.log(revolvingSchedule({ balance: 100000, annualRate: 0.15, payment: 10000 }).length); // 定額リボは何か月で終わるか
