/**
 * A/B テストの割り付けと判定。外部ライブラリ不要。
 * - assignVariant: ユーザー ID と実験キーから常に同じ群へ（保存不要・重みつき）
 * - zTestProportions: 2 群の割合の差の検定（両側・連続性補正なし）と信頼区間
 * - requiredSampleSize: 1 群あたりに必要な人数
 * - srmCheck: 割り付けの偏り（Sample Ratio Mismatch）の検査。偏っていたら結果を信用しない
 */
export type Variant = { name: string; weight: number };
export class ExperimentError extends Error {}

/** FNV-1a 32bit（暗号用途ではない。分布が均一で、同じ入力は常に同じ値） */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // 末尾の差を全体へ広げる（連番の ID でも偏らないように）
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function assignVariant(userId: string, experimentKey: string, variants: Variant[]): string {
  if (!userId) throw new ExperimentError('userId が空です');
  if (variants.length < 2) throw new ExperimentError('群は 2 つ以上必要です');
  if (new Set(variants.map((v) => v.name)).size !== variants.length) throw new ExperimentError('群の名前が重複しています');
  const total = variants.reduce((s, v) => {
    if (!(v.weight >= 0) || !Number.isFinite(v.weight)) throw new ExperimentError(`重みが不正です: ${v.name}`);
    return s + v.weight;
  }, 0);
  if (total <= 0) throw new ExperimentError('重みの合計は 0 より大きくしてください');
  const point = (hash32(`${experimentKey}:${userId}`) / 2 ** 32) * total;
  let acc = 0;
  for (const v of variants) {
    acc += v.weight;
    if (point < acc && v.weight > 0) return v.name;
  }
  return variants.filter((v) => v.weight > 0).at(-1)!.name;
}

/** 標準正規分布の累積分布（Abramowitz-Stegun 7.1.26。誤差 1.5e-7 程度） */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t;
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}
/** 標準正規分布の分位点（二分法。p は 0〜1 の開区間） */
export function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) throw new ExperimentError('p は 0〜1 の開区間にしてください');
  let lo = -10, hi = 10;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (normalCdf(mid) < p) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export type Arm = { visitors: number; conversions: number };
function checkArm(a: Arm, label: string) {
  if (!Number.isInteger(a.visitors) || !Number.isInteger(a.conversions) || a.visitors <= 0 || a.conversions < 0 || a.conversions > a.visitors)
    throw new ExperimentError(`${label}の人数・成果の数が不正です`);
}
export function zTestProportions(control: Arm, treatment: Arm, alpha = 0.05) {
  checkArm(control, '対照群');
  checkArm(treatment, '試験群');
  const p1 = control.conversions / control.visitors;
  const p2 = treatment.conversions / treatment.visitors;
  const pooled = (control.conversions + treatment.conversions) / (control.visitors + treatment.visitors);
  const se0 = Math.sqrt(pooled * (1 - pooled) * (1 / control.visitors + 1 / treatment.visitors));
  const z = se0 === 0 ? 0 : (p2 - p1) / se0;
  const pValue = se0 === 0 ? 1 : 2 * (1 - normalCdf(Math.abs(z)));
  const se = Math.sqrt((p1 * (1 - p1)) / control.visitors + (p2 * (1 - p2)) / treatment.visitors);
  const zc = normalQuantile(1 - alpha / 2);
  const diff = p2 - p1;
  return { controlRate: p1, treatmentRate: p2, diff, relativeLift: p1 === 0 ? null : diff / p1, z, pValue, significant: pValue < alpha, ci: [diff - zc * se, diff + zc * se] as [number, number] };
}

/** 1 群あたりの必要人数。baseline=現在の割合、mde=検出したい絶対差（0.02 = 2 ポイント） */
export function requiredSampleSize(baseline: number, mde: number, alpha = 0.05, power = 0.8): number {
  const p2 = baseline + mde;
  if (!(baseline > 0 && baseline < 1) || !(p2 > 0 && p2 < 1) || mde === 0) throw new ExperimentError('baseline と baseline+mde は 0〜1 の開区間、mde は 0 以外にしてください');
  const za = normalQuantile(1 - alpha / 2);
  const zb = normalQuantile(power);
  const n = ((za + zb) ** 2 * (baseline * (1 - baseline) + p2 * (1 - p2))) / mde ** 2;
  return Math.ceil(n);
}

/** 割り付け比率の検査（カイ二乗・自由度 = 群数 - 1）。p < 0.001 なら配信やログの欠落を疑う */
export function srmCheck(observed: number[], expectedWeights: number[], threshold = 0.001) {
  if (observed.length !== expectedWeights.length || observed.length < 2) throw new ExperimentError('群の数が合いません');
  const total = observed.reduce((a, b) => a + b, 0);
  const wsum = expectedWeights.reduce((a, b) => a + b, 0);
  if (total <= 0 || wsum <= 0) throw new ExperimentError('人数と重みは正にしてください');
  let chi2 = 0;
  observed.forEach((o, i) => {
    const e = (total * expectedWeights[i]!) / wsum;
    if (e <= 0) throw new ExperimentError('期待値が 0 の群があります');
    chi2 += (o - e) ** 2 / e;
  });
  const df = observed.length - 1;
  return { chi2, df, pValue: chiSquareSf(chi2, df), mismatch: chiSquareSf(chi2, df) < threshold };
}
/** カイ二乗分布の上側確率（正則化不完全ガンマ関数の級数・連分数） */
export function chiSquareSf(x: number, df: number): number {
  if (x <= 0) return 1;
  const a = df / 2, xx = x / 2;
  const lg = lnGamma(a);
  if (xx < a + 1) {
    let sum = 1 / a, term = sum;
    for (let n = 1; n < 500; n++) {
      term *= xx / (a + n);
      sum += term;
      if (Math.abs(term) < Math.abs(sum) * 1e-14) break;
    }
    return 1 - sum * Math.exp(-xx + a * Math.log(xx) - lg);
  }
  let b = xx + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-xx + a * Math.log(xx) - lg) * h;
}
function lnGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (const cj of c) ser += cj / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}
