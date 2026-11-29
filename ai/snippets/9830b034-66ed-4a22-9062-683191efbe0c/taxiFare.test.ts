import { describe, expect, it } from "vitest";
import { TaxiError, taxiFare, type TaxiRates } from "./taxiFare";

const rates: TaxiRates = {
  initialFare: 500,
  initialMeters: 1096,
  stepMeters: 255,
  stepFare: 100,
  lowSpeedSecondsPerStep: 90,
};

describe("taxiFare", () => {
  it("初乗りの距離までは初乗り運賃、超えたら加算の距離ごとに切り上げ", () => {
    expect(taxiFare({ meters: 0 }, rates)).toMatchObject({
      steps: 0,
      baseFare: 500,
      total: 500,
    });
    expect(taxiFare({ meters: 1096 }, rates).baseFare).toBe(500);
    expect(taxiFare({ meters: 1097 }, rates)).toMatchObject({
      steps: 1,
      baseFare: 600,
    });
    expect(taxiFare({ meters: 1096 + 255 }, rates).steps).toBe(1);
    expect(taxiFare({ meters: 1096 + 256 }, rates).steps).toBe(2);
  });
  it("低速走行の時間は、一定秒ごとに 1 加算（端数は切り捨て）", () => {
    const r = taxiFare({ meters: 1000, lowSpeedSeconds: 300 }, rates);
    expect(r.steps).toBe(3); // 300 / 90 = 3.33 → 3
    expect(r.baseFare).toBe(800);
    expect(
      taxiFare(
        { meters: 1000, lowSpeedSeconds: 300 },
        { ...rates, lowSpeedSecondsPerStep: 0 },
      ).steps,
    ).toBe(0);
  });
  it("深夜早朝の割増は運賃にかけ、10 円未満は切り上げる（迎車料金・実費は対象外）", () => {
    const r = taxiFare(
      { meters: 5000, night: true, dispatchFee: 300, tolls: 700 },
      rates,
    );
    // 距離加算 ceil((5000-1096)/255)=16 → 500+1600=2100、2 割増 2520
    expect(r).toMatchObject({
      steps: 16,
      baseFare: 2100,
      nightSurcharge: 420,
      dispatchFee: 300,
      tolls: 700,
      total: 2520 + 300 + 700,
    });
    expect(taxiFare({ meters: 1097, night: true }, rates)).toMatchObject({
      baseFare: 600,
      nightSurcharge: 120,
      total: 720,
    });
  });
  it("丸めの単位を指定でき、1 なら丸めない", () => {
    expect(
      taxiFare({ meters: 1097, night: true }, { ...rates, initialFare: 505 }, 1)
        .total,
    ).toBe(Math.ceil(605 * 1.2));
    expect(
      taxiFare({ meters: 1097, night: true }, { ...rates, initialFare: 505 })
        .total % 10,
    ).toBe(0);
  });
  it("不正な入力は拒否する", () => {
    expect(() => taxiFare({ meters: -1 }, rates)).toThrow(TaxiError);
    expect(() => taxiFare({ meters: 1 }, { ...rates, stepMeters: 0 })).toThrow(
      TaxiError,
    );
    expect(() => taxiFare({ meters: 1 }, rates, 0)).toThrow(TaxiError);
    expect(() => taxiFare({ meters: 1, tolls: -1 }, rates)).toThrow(TaxiError);
  });
});
