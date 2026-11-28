/**
 * SaaS の指標計算（MRR の動き・NRR/GRR・解約率・LTV・NPS・CSAT）。顧客ごとの月次の MRR を渡すと、
 * 新規・拡大・縮小・解約・再開に分けて増減を出す。外部ライブラリ不要。
 */
export type MrrMap = Record<string, number>; // 顧客 ID → その月の MRR（円。0 や未掲載は契約なし）

export function mrrMovement(prev: MrrMap, curr: MrrMap, everActive: Set<string> = new Set()) {
  let newMrr = 0, expansion = 0, contraction = 0, churn = 0, reactivation = 0;
  const ids = new Set([...Object.keys(prev), ...Object.keys(curr)]);
  for (const id of ids) {
    const p = prev[id] ?? 0, c = curr[id] ?? 0;
    if (p === 0 && c > 0) (everActive.has(id) ? (reactivation += c) : (newMrr += c));
    else if (p > 0 && c === 0) churn += p;
    else if (c > p) expansion += c - p;
    else if (c < p) contraction += p - c;
  }
  const start = Object.values(prev).reduce((a, b) => a + b, 0);
  const end = Object.values(curr).reduce((a, b) => a + b, 0);
  return {
    start, end, new: newMrr, expansion, contraction, churn, reactivation,
    // 検算: start + new + reactivation + expansion - contraction - churn = end
    nrr: start === 0 ? null : (start + expansion - contraction - churn) / start, // 既存顧客の売上維持率（拡大込み）
    grr: start === 0 ? null : (start - contraction - churn) / start, // 拡大を除いた維持率（100% を超えない）
    logoChurnRate: (() => {
      const before = Object.values(prev).filter((v) => v > 0).length;
      const lost = Object.keys(prev).filter((id) => (prev[id] ?? 0) > 0 && (curr[id] ?? 0) === 0).length;
      return before === 0 ? null : lost / before;
    })(),
  };
}
export const arr = (mrr: number) => mrr * 12;

/** LTV = 顧客あたり月次売上 × 粗利率 ÷ 月次解約率。解約率が 0 なら無限大になるので null */
export function ltv(o: { arpa: number; grossMargin: number; monthlyChurn: number }): number | null {
  if (!(o.arpa >= 0) || !(o.grossMargin >= 0 && o.grossMargin <= 1) || !(o.monthlyChurn >= 0 && o.monthlyChurn <= 1)) throw new RangeError('arpa は 0 以上、粗利率・解約率は 0〜1 にしてください');
  return o.monthlyChurn === 0 ? null : (o.arpa * o.grossMargin) / o.monthlyChurn;
}
/** CAC 回収期間（月）= CAC ÷ (顧客あたり月次売上 × 粗利率) */
export const paybackMonths = (cac: number, arpa: number, grossMargin: number) => (arpa * grossMargin > 0 ? cac / (arpa * grossMargin) : null);

/** NPS（0〜10 点の回答）。推奨者 9–10、中立 7–8、批判者 0–6。結果は -100〜100 */
export function nps(scores: number[]) {
  if (!scores.length || scores.some((s) => !Number.isInteger(s) || s < 0 || s > 10)) throw new RangeError('0〜10 の整数の回答が 1 件以上必要です');
  const promoters = scores.filter((s) => s >= 9).length, detractors = scores.filter((s) => s <= 6).length;
  return { score: ((promoters - detractors) / scores.length) * 100, promoters, passives: scores.length - promoters - detractors, detractors };
}
/** CSAT: 5 段階の回答のうち満足（既定 4 以上）の割合 */
export function csat(scores: number[], satisfiedFrom = 4): number {
  if (!scores.length || scores.some((s) => !Number.isInteger(s) || s < 1 || s > 5)) throw new RangeError('1〜5 の整数の回答が 1 件以上必要です');
  return scores.filter((s) => s >= satisfiedFrom).length / scores.length;
}
