import { forecastCash } from './cashflowForecast';

// 4 月: 期首残高 100 万円。月末の入金 200 万円、25 日に給与 180 万円、10 日に家賃 40 万円
const f = forecastCash({
  openingBalance: 1_000_000,
  from: '2026-04-01',
  to: '2026-04-30',
  events: [
    { date: '2026-04-10', amount: -400_000, label: '家賃' },
    { date: '2026-04-25', amount: -1_800_000, label: '給与' },
    { date: '2026-04-30', amount: 2_000_000, label: '売掛金の入金' },
  ],
});
console.log(f.shortfallDate, f.maxShortfall); // 2026-04-25 1200000（25 日に残高が -1,200,000 になる）
