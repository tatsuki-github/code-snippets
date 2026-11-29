// スプリントの予測: 過去のベロシティ（完了したストーリーポイント）から、残りのポイントが終わるスプリント数の幅と、
// キャパシティ（人日 × 集中率）から次のスプリントに入れるポイント、バーンダウン（理想線と実績の差）を出す。自己完結。

export class ForecastError extends Error {}

function checkVelocities(v: readonly number[]): void {
  if (v.length === 0) throw new ForecastError("過去のベロシティが必要です");
  if (v.some((x) => !(x >= 0) || !Number.isFinite(x)))
    throw new ForecastError("ベロシティは 0 以上の数値にしてください");
}

export interface VelocityStats {
  mean: number;
  median: number;
  min: number;
  max: number;
  /** 直近 n 回の平均（既定 3） */
  recentMean: number;
}

export function velocityStats(
  velocities: readonly number[],
  recent = 3,
): VelocityStats {
  checkVelocities(velocities);
  const sorted = [...velocities].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const tail = velocities.slice(-Math.max(1, recent));
  const avg = (xs: readonly number[]) =>
    xs.reduce((s, x) => s + x, 0) / xs.length;
  return {
    mean: avg(velocities),
    median,
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!,
    recentMean: avg(tail),
  };
}

export interface Forecast {
  /** 楽観（最大ベロシティ）・標準（直近の平均）・悲観（最小ベロシティ）で終わるまでのスプリント数（切り上げ）。ベロシティ 0 なら null */
  optimistic: number | null;
  expected: number | null;
  pessimistic: number | null;
}

export function forecastSprints(
  remainingPoints: number,
  velocities: readonly number[],
): Forecast {
  if (!(remainingPoints >= 0))
    throw new ForecastError("remainingPoints は 0 以上");
  const s = velocityStats(velocities);
  const n = (v: number): number | null =>
    remainingPoints === 0 ? 0 : v > 0 ? Math.ceil(remainingPoints / v) : null;
  return {
    optimistic: n(s.max),
    expected: n(s.recentMean),
    pessimistic: n(s.min),
  };
}

export interface CapacityInput {
  /** 各メンバーのスプリント内の稼働可能日数（休暇・会議を引いた後） */
  memberDays: readonly number[];
  /** 開発に使える割合（0〜1。既定 0.7） */
  focus?: number;
  /** 過去の「1 人日あたりの完了ポイント」（過去のベロシティ ÷ 人日の平均） */
  pointsPerPersonDay: number;
}

/** 次のスプリントに入れられるポイントの目安 = 人日の合計 × 集中率 × 1 人日あたりの完了ポイント */
export function sprintCapacity(c: CapacityInput): number {
  const focus = c.focus ?? 0.7;
  if (!(focus > 0 && focus <= 1))
    throw new ForecastError("focus は 0 より大きく 1 以下");
  if (!(c.pointsPerPersonDay >= 0))
    throw new ForecastError("pointsPerPersonDay は 0 以上");
  if (c.memberDays.some((d) => !(d >= 0)))
    throw new ForecastError("稼働日数は 0 以上");
  const days = c.memberDays.reduce((s, d) => s + d, 0);
  return Math.floor(days * focus * c.pointsPerPersonDay * 10) / 10;
}

export interface BurndownPoint {
  day: number;
  ideal: number;
  actual: number | null;
  /** 実績 − 理想（正なら遅れ） */
  gap: number | null;
}

/** バーンダウン: 総ポイントを日数で直線に減らす理想線と、各日の残りポイント（実績。未来の日は null）の差。 */
export function burndown(
  totalPoints: number,
  days: number,
  actualRemaining: readonly number[],
): BurndownPoint[] {
  if (!(totalPoints >= 0) || !Number.isInteger(days) || days < 1)
    throw new ForecastError("totalPoints は 0 以上、days は 1 以上の整数");
  if (actualRemaining.length > days + 1)
    throw new ForecastError("actualRemaining が日数を超えています");
  const out: BurndownPoint[] = [];
  for (let d = 0; d <= days; d++) {
    const ideal = Math.round(totalPoints * (1 - d / days) * 100) / 100;
    const actual = d < actualRemaining.length ? actualRemaining[d]! : null;
    out.push({
      day: d,
      ideal,
      actual,
      gap: actual === null ? null : Math.round((actual - ideal) * 100) / 100,
    });
  }
  return out;
}
