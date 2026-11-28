/**
 * テクニカル指標（単純移動平均・指数移動平均・RSI・MACD・ボリンジャーバンド）。株価・為替・売上・アクセスなどの時系列に。
 * 値が足りない先頭は null。計算の定義は一般的なもの（RSI は Wilder の平滑化、EMA の初期値は最初の period 個の平均）。外部ライブラリ不要。
 * 投資の助言ではなく、計算の部品。
 */
const need = (n: number, name: string) => {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`${name} は 1 以上の整数にしてください`);
};
export type Series = (number | null)[];

export function sma(values: number[], period: number): Series {
  need(period, 'period');
  const out: Series = Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i]!;
    if (i >= period) sum -= values[i - period]!;
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}
export function ema(values: number[], period: number): Series {
  need(period, 'period');
  const out: Series = Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) out[i] = prev = values[i]! * k + prev * (1 - k);
  return out;
}
/** RSI（0〜100）。最初の値は period 個の変化から。値動きが無い（上昇も下落も 0）ときは 50 */
export function rsi(values: number[], period = 14): Series {
  need(period, 'period');
  const out: Series = Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i]! - values[i - 1]!;
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= period; loss /= period;
  const toRsi = (g: number, l: number) => (g === 0 && l === 0 ? 50 : l === 0 ? 100 : 100 - 100 / (1 + g / l));
  out[period] = toRsi(gain, loss);
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i]! - values[i - 1]!;
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = toRsi(gain, loss);
  }
  return out;
}
/** MACD = 短期 EMA - 長期 EMA、シグナル = MACD の EMA、ヒストグラム = MACD - シグナル（既定 12・26・9） */
export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9) {
  if (fast >= slow) throw new RangeError('fast は slow より小さくしてください');
  const f = ema(values, fast), s = ema(values, slow);
  const line: Series = values.map((_, i) => (f[i] === null || s[i] === null ? null : f[i]! - s[i]!));
  const firstIdx = line.findIndex((x) => x !== null);
  const signal: Series = Array(values.length).fill(null);
  if (firstIdx >= 0) ema(line.slice(firstIdx) as number[], signalPeriod).forEach((v, j) => (signal[firstIdx + j] = v));
  const histogram: Series = line.map((x, i) => (x === null || signal[i] === null ? null : x - signal[i]!));
  return { macd: line, signal, histogram };
}
/** ボリンジャーバンド: 移動平均 ± k × 標準偏差（母集団）。既定 20 日・2σ */
export function bollinger(values: number[], period = 20, k = 2) {
  need(period, 'period');
  const mid = sma(values, period);
  const upper: Series = [], lower: Series = [];
  values.forEach((_, i) => {
    if (mid[i] === null) { upper.push(null); lower.push(null); return; }
    const w = values.slice(i - period + 1, i + 1);
    const sd = Math.sqrt(w.reduce((s, x) => s + (x - mid[i]!) ** 2, 0) / period);
    upper.push(mid[i]! + k * sd);
    lower.push(mid[i]! - k * sd);
  });
  return { middle: mid, upper, lower };
}
