import { remainingSchedule, residentTaxSchedule } from './residentTaxSchedule';

// 年税額 123,400 円 → 7 月〜翌 5 月は 10,200 円、6 月は端数をまとめて 11,200 円
console.log(residentTaxSchedule(123_400).map((m) => `${m.month}月:${m.amount}`).join(' '));

// 10 月から特別徴収を始める場合（10〜12 月と 1〜5 月の 8 回）
console.log(remainingSchedule(80_000, [10, 11, 12, 1, 2, 3, 4, 5]).map((m) => m.amount)); // [10000, 10000, ...]
