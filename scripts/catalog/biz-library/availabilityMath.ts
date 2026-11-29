// 稼働率（SLA）の計算: 稼働率 ⇄ 許容されるダウンタイム、直列・並列構成の合成稼働率、障害の記録からの実績稼働率と SLA 違反の判定。
// 自己完結（外部依存なし）。時間はミリ秒・分で扱う。

export class AvailabilityError extends Error {}

const MIN = 60_000;

function checkRatio(a: number, label = "稼働率"): void {
  if (!Number.isFinite(a) || a < 0 || a > 1)
    throw new AvailabilityError(
      `${label} は 0〜1 の割合で指定してください（99.9% なら 0.999）: ${a}`,
    );
}

/** 期間（分）の中で許される停止時間（分）。例: 0.999 で 30 日 → 43.2 分 */
export function allowedDowntimeMinutes(
  availability: number,
  periodMinutes: number,
): number {
  checkRatio(availability);
  if (!(periodMinutes > 0)) throw new AvailabilityError("期間は正の数（分）");
  return Math.round(periodMinutes * (1 - availability) * 1000) / 1000;
}

/** 停止時間（分）から稼働率の割合 */
export function availabilityFromDowntime(
  downtimeMinutes: number,
  periodMinutes: number,
): number {
  if (!(periodMinutes > 0)) throw new AvailabilityError("期間は正の数（分）");
  if (!(downtimeMinutes >= 0)) throw new AvailabilityError("停止時間は 0 以上");
  return Math.max(0, 1 - downtimeMinutes / periodMinutes);
}

/** 「9 の数」を稼働率に: 3 → 0.999（スリーナイン） */
export function nines(n: number): number {
  if (!Number.isInteger(n) || n < 1 || n > 9)
    throw new AvailabilityError("n は 1〜9 の整数");
  return 1 - 10 ** -n;
}

/** 直列（すべてが動く必要がある）= 積 */
export function serial(parts: readonly number[]): number {
  parts.forEach((p) => checkRatio(p));
  return parts.reduce((a, p) => a * p, 1);
}

/** 並列（どれか 1 つ動けばよい）= 1 − 全部が止まる確率 */
export function parallel(parts: readonly number[]): number {
  if (parts.length === 0) throw new AvailabilityError("構成要素がありません");
  parts.forEach((p) => checkRatio(p));
  return 1 - parts.reduce((a, p) => a * (1 - p), 1);
}

export interface Outage {
  /** 開始・終了（ミリ秒）。重なる障害は合算せず和集合で数える */
  start: number;
  end: number;
  /** 計画メンテナンスなど、SLA の計算から除く停止 */
  excluded?: boolean;
}

/** 障害の記録から、期間内の停止時間（分・重なりは和集合・期間外は切り取り）を出す */
export function downtimeMinutes(
  outages: readonly Outage[],
  periodStart: number,
  periodEnd: number,
): number {
  if (!(periodEnd > periodStart))
    throw new AvailabilityError("期間の終わりは始まりより後");
  const spans = outages
    .filter((o) => !o.excluded)
    .map((o) => {
      if (!(o.end >= o.start))
        throw new AvailabilityError("障害の終了が開始より前");
      return [
        Math.max(o.start, periodStart),
        Math.min(o.end, periodEnd),
      ] as const;
    })
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let curS = -Infinity;
  let curE = -Infinity;
  for (const [s, e] of spans) {
    if (s > curE) {
      if (curE > curS) total += curE - curS;
      curS = s;
      curE = e;
    } else curE = Math.max(curE, e);
  }
  if (curE > curS) total += curE - curS;
  return total / MIN;
}

export interface SlaReport {
  periodMinutes: number;
  downtimeMinutes: number;
  availability: number;
  target: number;
  /** 目標を満たしたか */
  met: boolean;
  /** 残りの許容停止時間（分。負なら超過） */
  budgetRemainingMinutes: number;
}

export function slaReport(
  outages: readonly Outage[],
  periodStart: number,
  periodEnd: number,
  target: number,
): SlaReport {
  checkRatio(target, "目標");
  const periodMinutes = (periodEnd - periodStart) / MIN;
  const down = downtimeMinutes(outages, periodStart, periodEnd);
  const availability = availabilityFromDowntime(down, periodMinutes);
  const allowed = allowedDowntimeMinutes(target, periodMinutes);
  return {
    periodMinutes,
    downtimeMinutes: down,
    availability,
    target,
    met: availability >= target - 1e-12,
    budgetRemainingMinutes: Math.round((allowed - down) * 1000) / 1000,
  };
}
