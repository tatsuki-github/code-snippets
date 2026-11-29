import { checkContinuousDriving, checkDriverHours } from './driverHours';

const r = checkDriverHours([
  { date: '2026-04-01', start: '06:00', end: '20:30', breakMin: 90, drivingMin: 520 }, // 14.5 時間拘束
  { date: '2026-04-02', start: '05:00', end: '18:00', breakMin: 60, drivingMin: 560 }, // 休息 8.5 時間
]);
console.log(r.findings);
console.log(checkContinuousDriving([{ type: 'drive', min: 150 }, { type: 'break', min: 15 }, { type: 'drive', min: 150 }])); // 15 分の休憩だけでは足りない
