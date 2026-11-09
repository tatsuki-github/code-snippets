import { freeMinutesFor, parkingFee, type Tariff } from './parkingFee';

// 昼 8:00〜22:00 は 30 分 200 円、夜 22:00〜8:00 は 60 分 100 円。入庫から 24 時間ごとに最大 1,500 円。15 分以内は無料
const tariff: Tariff = { bands: [{ from: '08:00', to: '22:00', unitMin: 30, price: 200 }, { from: '22:00', to: '08:00', unitMin: 60, price: 100 }], graceMin: 15, maxPer24h: 1500 };
const jst = (s: string) => new Date(`${s}+09:00`);

// お買い上げ 2,000 円以上で 2 時間、5,000 円以上で 3 時間無料(最も長い 1 つだけ)
const freeMin = freeMinutesFor(5_400, [{ minAmount: 2_000, freeMin: 120 }, { minAmount: 5_000, freeMin: 180 }]);
console.log(parkingFee(jst('2026-11-09T10:00:00'), jst('2026-11-09T14:10:00'), tariff, { freeMin })); // 13:00 から 70 分 → 3 単位 600 円
console.log(parkingFee(jst('2026-11-09T21:00:00'), jst('2026-11-10T09:00:00'), tariff).fee); // 昼 2 単位 + 夜 10 単位 + 昼 2 単位 = 1,800 円 → 最大 1,500 円
