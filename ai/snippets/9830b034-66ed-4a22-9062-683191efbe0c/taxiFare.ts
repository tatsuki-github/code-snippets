// タクシー運賃の計算: 初乗り運賃（距離）、加算（一定の距離ごと）、時間距離併用（低速走行の時間を加算に換算）、
// 深夜早朝割増（既定 2 割）、迎車・予約料金、高速料金などの実費。運賃表は事業区域ごとに異なるため引数で渡す。自己完結。

export interface TaxiRates {
  /** 初乗り運賃（円）と、それに含まれる距離（m） */
  initialFare: number;
  initialMeters: number;
  /** 加算: この距離（m）ごとに加算運賃（円） */
  stepMeters: number;
  stepFare: number;
  /** 時間距離併用: 低速（時速 10km 以下など）の走行の累計がこの秒数ごとに 1 加算（0 や省略で無効） */
  lowSpeedSecondsPerStep?: number;
  /** 深夜早朝割増の率（0.2 = 2 割増。既定 0.2） */
  nightSurchargeRate?: number;
}

export interface TaxiRide {
  /** 走行距離（m） */
  meters: number;
  /** 低速走行の累計（秒）。時間距離併用の運賃で加算に換算する */
  lowSpeedSeconds?: number;
  /** 深夜早朝（22 時〜5 時）にかかる乗車か。割増は運賃全体にかける簡易版 */
  night?: boolean;
  /** 迎車・予約料金（円。割増の対象外） */
  dispatchFee?: number;
  /** 高速料金・有料道路など実費（円。割増の対象外） */
  tolls?: number;
}

export interface TaxiFare {
  /** 運賃のうち加算された回数（距離と時間の合計） */
  steps: number;
  baseFare: number;
  nightSurcharge: number;
  dispatchFee: number;
  tolls: number;
  total: number;
}

export class TaxiError extends Error {}

/** 運賃を 10 円未満切り上げ（多くの地域の運用）にする丸め。1 にすれば丸めない。 */
export function taxiFare(
  ride: TaxiRide,
  rates: TaxiRates,
  roundTo = 10,
): TaxiFare {
  if (!(ride.meters >= 0) || !Number.isFinite(ride.meters))
    throw new TaxiError("走行距離は 0 以上");
  if (
    !(rates.initialFare >= 0) ||
    !(rates.initialMeters >= 0) ||
    !(rates.stepMeters > 0) ||
    !(rates.stepFare >= 0)
  )
    throw new TaxiError("運賃表が不正です");
  if (!Number.isInteger(roundTo) || roundTo < 1)
    throw new TaxiError("roundTo は 1 以上の整数");
  const timeStepSec = rates.lowSpeedSecondsPerStep ?? 0;
  if (timeStepSec < 0) throw new TaxiError("lowSpeedSecondsPerStep は 0 以上");
  const over = Math.max(0, ride.meters - rates.initialMeters);
  // 距離の加算は、初乗りを超えた距離を step ごとに切り上げ
  const distanceSteps = Math.ceil(over / rates.stepMeters);
  const timeSteps =
    timeStepSec > 0 ? Math.floor((ride.lowSpeedSeconds ?? 0) / timeStepSec) : 0;
  const steps = distanceSteps + timeSteps;
  const baseFare = rates.initialFare + steps * rates.stepFare;
  const nightRaw = ride.night
    ? baseFare * (rates.nightSurchargeRate ?? 0.2)
    : 0;
  const fareBeforeRound = baseFare + nightRaw;
  const rounded = Math.ceil(fareBeforeRound / roundTo - 1e-9) * roundTo;
  const nightSurcharge = rounded - baseFare;
  const dispatchFee = ride.dispatchFee ?? 0;
  const tolls = ride.tolls ?? 0;
  if (!(dispatchFee >= 0) || !(tolls >= 0))
    throw new TaxiError("迎車料金・実費は 0 以上");
  return {
    steps,
    baseFare,
    nightSurcharge,
    dispatchFee,
    tolls,
    total: rounded + dispatchFee + tolls,
  };
}
