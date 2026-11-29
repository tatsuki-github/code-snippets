import { taxiFare, type TaxiRates } from "./taxiFare";

// 運賃表は事業区域の最新のものを渡す（以下は例: 初乗り 1.096km まで 500 円、以後 255m ごとに 100 円、低速 90 秒ごとに 1 加算）
const rates: TaxiRates = {
  initialFare: 500,
  initialMeters: 1096,
  stepMeters: 255,
  stepFare: 100,
  lowSpeedSecondsPerStep: 90,
};
console.log(taxiFare({ meters: 5000, lowSpeedSeconds: 300 }, rates)); // 距離の加算 + 時間の加算
console.log(
  taxiFare({ meters: 5000, night: true, dispatchFee: 300, tolls: 700 }, rates),
);
