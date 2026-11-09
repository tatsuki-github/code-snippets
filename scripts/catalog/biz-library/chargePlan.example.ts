import { immediateCost, planCharging, planSite, priceAt, type Tariff } from './chargePlan';

const tariff: Tariff = { base: 31, bands: [{ from: '23:00', to: '07:00', yen: 18.5 }, { from: '17:00', to: '23:00', yen: 37.5 }] }; // 夜間割引・夕方のピーク
const jst = (s: string) => new Date(`${s}+09:00`);
console.log(priceAt(tariff, jst('2026-11-09T23:30:00')), priceAt(tariff, jst('2026-11-09T12:00:00'))); // 18.5, 31
const req = { needKwh: 30, powerKw: 6, plugAt: jst('2026-11-09T18:00:00'), readyBy: jst('2026-11-10T07:00:00') };
const plan = planCharging(req, tariff);
console.log(plan.cost, immediateCost(req, tariff).cost); // 616.67（夜間に寄せる） と 1186.67（すぐ充電）
console.log(planSite([{ id: 'A', ...req }, { id: 'B', ...req }], tariff, { siteKw: 8 }).peakKw); // 拠点の上限 8 kW に収まる
