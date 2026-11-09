/**
 * テスト・評価の統計（LLM の出力評価、E2E の不安定なテスト、A/B の合否）。
 * - wilsonInterval: 合格率の信頼区間（Wilson。少ない試行や 0%・100% でも 0〜1 を外れない）
 * - passAtK: 1 問を n 回試して c 回正解だったとき、k 回試せば少なくとも 1 回は正解する確率の不偏推定（pass@k）
 * - classifyFlaky: 同じテストの複数回の結果から 安定して成功／安定して失敗／不安定 を分ける
 * - compareRuns: 同じ問題の 2 回の評価（基準と候補）を対応づけて、悪化・改善を McNemar の正確検定で判定する（問題ごとの難しさに左右されない）
 * 乱数は使わない。結果は入力の順に左右されない。
 */
export function wilsonInterval(successes: number, n: number, z = 1.96): { rate: number; lower: number; upper: number } {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
  if (!Number.isInteger(successes) || successes < 0 || successes > n) throw new RangeError('successes must be an integer between 0 and n');
  if (!(z > 0)) throw new RangeError('z must be positive');
  const p = successes / n;
  const z2 = z * z;
  const denom = 1 + z2 / n;
  const centre = (p + z2 / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / denom;
  return { rate: p, lower: Math.max(0, centre - half), upper: Math.min(1, centre + half) };
}

/** 1 − C(n−c, k) / C(n, k)。大きな n でも桁あふれしない積の形で計算する。 */
export function passAtK(n: number, c: number, k: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
  if (!Number.isInteger(c) || c < 0 || c > n) throw new RangeError('c must be an integer between 0 and n');
  if (!Number.isInteger(k) || k < 1 || k > n) throw new RangeError('k must be an integer between 1 and n');
  if (n - c < k) return 1;
  let prod = 1;
  for (let i = n - c + 1; i <= n; i++) prod *= 1 - k / i;
  return 1 - prod;
}

export type Flaky = { passes: number; n: number; rate: number; kind: 'stable_pass' | 'stable_fail' | 'flaky' };
export function classifyFlaky(runs: readonly boolean[]): Flaky {
  if (runs.length === 0) throw new RangeError('runs must not be empty');
  const passes = runs.filter(Boolean).length;
  return { passes, n: runs.length, rate: passes / runs.length, kind: passes === runs.length ? 'stable_pass' : passes === 0 ? 'stable_fail' : 'flaky' };
}

/** 二項分布 B(n, 1/2) の P(X ≤ k) を対数で足し上げる（n が数千でも安定）。 */
function binomHalfCdf(k: number, n: number): number {
  let logC = 0; // log C(n, 0)
  let sum = 0;
  const logHalfN = n * Math.log(0.5);
  for (let i = 0; i <= k; i++) {
    sum += Math.exp(logC + logHalfN);
    logC += Math.log(n - i) - Math.log(i + 1);
  }
  return Math.min(1, sum);
}

export type Comparison = { n: number; bothPass: number; bothFail: number; regressed: number; improved: number; pValue: number; verdict: 'regression' | 'improvement' | 'no_change' };
/** base と cand は同じ問題を同じ順に評価した合否。regressed = 基準は合格→候補は不合格。両側の正確な McNemar 検定。 */
export function compareRuns(base: readonly boolean[], cand: readonly boolean[], alpha = 0.05): Comparison {
  if (base.length !== cand.length) throw new RangeError('base and cand must have the same length');
  if (base.length === 0) throw new RangeError('runs must not be empty');
  if (!(alpha > 0 && alpha < 1)) throw new RangeError('alpha must be between 0 and 1');
  let bothPass = 0; let bothFail = 0; let regressed = 0; let improved = 0;
  base.forEach((b, i) => { const c = cand[i]!; if (b && c) bothPass++; else if (!b && !c) bothFail++; else if (b) regressed++; else improved++; });
  const d = regressed + improved;
  const pValue = d === 0 ? 1 : Math.min(1, 2 * binomHalfCdf(Math.min(regressed, improved), d));
  const verdict = pValue < alpha ? (regressed > improved ? 'regression' : 'improvement') : 'no_change';
  return { n: base.length, bothPass, bothFail, regressed, improved, pValue, verdict };
}
