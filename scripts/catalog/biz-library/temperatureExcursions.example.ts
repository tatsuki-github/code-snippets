import { findExcursions, growingDegreeDays, meanKineticTemperature } from './temperatureExcursions';

// 医薬品の保管: 2〜8℃。10 分以上の逸脱だけ記録する
const min = 60_000;
const log = [{ t: 0, temp: 5 }, { t: 30 * min, temp: 9.5 }, { t: 50 * min, temp: 4 }, { t: 55 * min, temp: 9 }, { t: 58 * min, temp: 5 }];
console.log(findExcursions(log, { min: 2, max: 8 }, { minDurationMs: 10 * min })); // 30〜50 分の 20 分間（最高 9.5℃）
console.log(meanKineticTemperature([5, 5, 5, 25]).toFixed(2)); // 単純平均 10℃ より高め

// 水稲の積算温度（基準 10℃）で出穂の目安
console.log(growingDegreeDays([{ date: '2026-05-01', tmax: 22, tmin: 12 }, { date: '2026-05-02', tmax: 25, tmin: 14 }], 10, { threshold: 15 }).reachedOn);
