/**
 * 得点の相対評価（偏差値・パーセンタイル順位・順位・ スタナイン・段階評価）。学力・適性・アセスメント・社内試験の結果表示向け。
 * - 偏差値 = 50 + 10 × (得点 − 平均) ÷ 標準偏差。日本の模試・適性検査の慣行に合わせ、母集団全体の標準偏差（母標準偏差）を使う。標準偏差が 0（全員同点）なら 50
 * - パーセンタイル順位: 同点は半分ずつ数える（(自分より下 + 同点の半分) ÷ 人数 × 100）。同点が多くても 0 や 100 に偏らない
 * - 順位: 同点は同順位（競争順位。1, 2, 2, 4）
 * - スタナイン: パーセンタイルを 1〜9 の 9 段階（4・11・23・40・60・77・89・96% が境）に
 * 母集団が小さいと偏差値は不安定なので、isReliable で人数を確かめる。得点は有限の数。
 */
export type NormStats = { n: number; mean: number; sd: number; sdSample: number };

function assertScores(values: readonly number[]): void {
  if (values.length === 0) throw new RangeError('scores must not be empty');
  for (const v of values) if (!Number.isFinite(v)) throw new RangeError('scores must be finite numbers');
}

/** 平均と標準偏差（sd は母標準偏差、sdSample は不偏標準偏差。人数 1 の sdSample は 0）。 */
export function stats(values: readonly number[]): NormStats {
  assertScores(values);
  const n = values.length;
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const ss = values.reduce((s, v) => s + (v - mean) ** 2, 0);
  return { n, mean, sd: Math.sqrt(ss / n), sdSample: n > 1 ? Math.sqrt(ss / (n - 1)) : 0 };
}

const roundHalfUp = (x: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f;
};

/** 偏差値。小数 digits 桁（既定 1）に四捨五入。標準偏差が 0 なら 50。 */
export function deviationValue(score: number, norm: { mean: number; sd: number }, digits = 1): number {
  if (!Number.isFinite(score) || !Number.isFinite(norm.mean) || !Number.isFinite(norm.sd) || norm.sd < 0) throw new RangeError('invalid score or norm');
  if (norm.sd === 0) return 50;
  return roundHalfUp(50 + (10 * (score - norm.mean)) / norm.sd, digits);
}

/** パーセンタイル順位（0〜100、同点は半分）。 */
export function percentileRank(values: readonly number[], score: number): number {
  assertScores(values);
  if (!Number.isFinite(score)) throw new RangeError('score must be finite');
  let below = 0;
  let equal = 0;
  for (const v of values) { if (v < score) below++; else if (v === score) equal++; }
  return ((below + equal / 2) / values.length) * 100;
}

/** 競争順位（高い得点が上位。同点は同順位で、次は飛ぶ）。 */
export function rankOf(values: readonly number[], score: number): { rank: number; of: number } {
  assertScores(values);
  return { rank: 1 + values.filter((v) => v > score).length, of: values.length };
}

const STANINE_CUTS = [4, 11, 23, 40, 60, 77, 89, 96] as const;
/** スタナイン（1〜9）。パーセンタイルが境の値ちょうどなら上の段階。 */
export function stanine(percentile: number): number {
  if (!(percentile >= 0 && percentile <= 100)) throw new RangeError('percentile must be between 0 and 100');
  let s = 1;
  for (const c of STANINE_CUTS) if (percentile >= c) s++;
  return s;
}

/** 段階評価。min の大きい順に最初に満たしたものを返す（どれも満たさなければ最後の段階）。 */
export function band<T extends { min: number; label: string }>(score: number, bands: readonly T[]): T {
  if (bands.length === 0) throw new RangeError('bands must not be empty');
  const sorted = [...bands].sort((a, b) => b.min - a.min);
  return sorted.find((b) => score >= b.min) ?? sorted[sorted.length - 1]!;
}

/** 母集団の人数が、偏差値を出してよい最小の人数（既定 30）以上か。 */
export const isReliable = (n: number, min = 30) => n >= min;

export type Scored = { id: string; score: number; deviation: number; percentile: number; rank: number; stanine: number };
/** 全員分をまとめて計算（母集団 = 渡した全員）。得点の高い順、同点は id 順（tieBreak で変えられる。id が乱数の UUID のときは名前順などを渡す）。 */
export function normalize(rows: readonly { id: string; score: number }[], o: { digits?: number; tieBreak?: (a: { id: string; score: number }, b: { id: string; score: number }) => number } = {}): { stats: NormStats; rows: Scored[] } {
  const values = rows.map((r) => r.score);
  const st = stats(values);
  const out = rows.map((r) => {
    const p = percentileRank(values, r.score);
    return { id: r.id, score: r.score, deviation: deviationValue(r.score, st, o.digits ?? 1), percentile: p, rank: rankOf(values, r.score).rank, stanine: stanine(p) };
  });
  const tie = o.tieBreak ?? ((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  out.sort((a, b) => b.score - a.score || tie(a, b));
  return { stats: st, rows: out };
}
