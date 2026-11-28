/**
 * 成績の統計（偏差値・順位・パーセンタイル）と、配点・必須科目の最低点つきの合否判定。外部ライブラリ不要。
 * 偏差値 = 50 + 10 × (得点 - 平均) ÷ 標準偏差（母集団の標準偏差）。
 */
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export function stats(scores: number[]) {
  if (!scores.length || scores.some((s) => !Number.isFinite(s))) throw new RangeError('得点は 1 件以上の数値にしてください');
  const m = mean(scores);
  const sd = Math.sqrt(mean(scores.map((s) => (s - m) ** 2)));
  return { n: scores.length, mean: m, sd, min: Math.min(...scores), max: Math.max(...scores) };
}
/** 偏差値。全員同点（標準偏差 0）なら全員 50。小数第 1 位に丸める */
export function deviationValue(score: number, scores: number[], digits = 1): number {
  const { mean: m, sd } = stats(scores);
  const v = sd === 0 ? 50 : 50 + (10 * (score - m)) / sd;
  const k = 10 ** digits;
  return Math.round(v * k) / k;
}
/** 順位（同点は同順位、次の順位は飛ぶ: 1, 2, 2, 4）。desc: 得点が高いほど上位（既定） */
export function ranks(scores: number[]): number[] {
  return scores.map((s) => 1 + scores.filter((x) => x > s).length);
}
/** パーセンタイル順位: 自分より低い人の割合 + 同点の半分（0〜100） */
export function percentileRank(score: number, scores: number[]): number {
  const below = scores.filter((x) => x < score).length, same = scores.filter((x) => x === score).length;
  return ((below + same / 2) / scores.length) * 100;
}

export type Subject = { name: string; max: number; weight?: number; minimum?: number };
export type Judgement = { total: number; maxTotal: number; weighted: number; passed: boolean; reasons: string[] };
/**
 * 合否判定。配点（weight、既定 1）で満点換算した合計が cutoff 以上で、必須の最低点（minimum）を全科目が満たすこと。
 * 得点の無い科目は 0 点扱いにせず例外（入力漏れを合格・不合格にしない）。
 */
export function judge(scores: Record<string, number>, subjects: Subject[], cutoff: number): Judgement {
  let weighted = 0, maxWeighted = 0, total = 0, maxTotal = 0;
  const reasons: string[] = [];
  for (const s of subjects) {
    const v = scores[s.name];
    if (v === undefined) throw new RangeError(`得点がありません: ${s.name}`);
    if (!(v >= 0 && v <= s.max)) throw new RangeError(`得点が範囲外です: ${s.name}（0〜${s.max}）`);
    const w = s.weight ?? 1;
    weighted += (v / s.max) * w * 100;
    maxWeighted += w * 100;
    total += v; maxTotal += s.max;
    if (s.minimum !== undefined && v < s.minimum) reasons.push(`${s.name} が最低点 ${s.minimum} に届いていません`);
  }
  const score100 = (weighted / maxWeighted) * 100; // 配点を考慮した 100 点満点
  if (score100 < cutoff) reasons.push(`合計 ${score100.toFixed(1)} 点がボーダー ${cutoff} 点に届いていません`);
  return { total, maxTotal, weighted: Math.round(score100 * 100) / 100, passed: reasons.length === 0, reasons };
}
