/**
 * 予算と実績の差異分析（科目ごとの差額・差異率・有利/不利・重要な差異の抽出）と、損益分岐点の計算。
 * 金額は円の整数を想定する（浮動小数の誤差を避けるため、割り算は最後だけ）。外部ライブラリ不要。
 */
export type AccountKind = 'revenue' | 'cost'; // 収益は実績が多いほど有利、費用は少ないほど有利
export type Line = { account: string; kind: AccountKind; budget: number; actual: number };
export type VarianceRow = { account: string; kind: AccountKind; budget: number; actual: number; variance: number; rate: number | null; favorable: boolean | null; material: boolean };
export type VarianceOptions = {
  /** 差異率がこの絶対値以上なら重要（既定 10%） */
  rateThreshold?: number;
  /** 差額の絶対値がこの金額以上でも重要（既定 無効）。両方満たしたものを重要にするなら both: true */
  amountThreshold?: number;
  both?: boolean;
};

export function varianceAnalysis(lines: Line[], o: VarianceOptions = {}): { rows: VarianceRow[]; operatingProfit: { budget: number; actual: number; variance: number } } {
  const rt = o.rateThreshold ?? 0.1;
  const seen = new Set<string>();
  const rows = lines.map((l) => {
    if (seen.has(l.account)) throw new Error(`科目が重複しています: ${l.account}`);
    seen.add(l.account);
    if (!Number.isFinite(l.budget) || !Number.isFinite(l.actual)) throw new Error(`金額が数値ではありません: ${l.account}`);
    const variance = l.actual - l.budget; // 実績 - 予算
    const rate = l.budget === 0 ? null : variance / Math.abs(l.budget);
    const favorable = variance === 0 ? null : l.kind === 'revenue' ? variance > 0 : variance < 0;
    const byRate = rate === null ? variance !== 0 : Math.abs(rate) >= rt;
    const byAmount = o.amountThreshold !== undefined && Math.abs(variance) >= o.amountThreshold;
    const material = o.amountThreshold === undefined ? byRate : o.both ? byRate && byAmount : byRate || byAmount;
    return { account: l.account, kind: l.kind, budget: l.budget, actual: l.actual, variance, rate, favorable, material };
  });
  const profit = (pick: (l: Line) => number) => lines.reduce((s, l) => s + (l.kind === 'revenue' ? pick(l) : -pick(l)), 0);
  const b = profit((l) => l.budget), a = profit((l) => l.actual);
  return { rows, operatingProfit: { budget: b, actual: a, variance: a - b } };
}

/** 損益分岐点（CVP 分析）。fixedCost=固定費、price=単価、variableCost=単位あたり変動費 */
export function breakEven(o: { fixedCost: number; price: number; variableCost: number; targetProfit?: number }) {
  if (!(o.price > 0) || o.variableCost < 0 || o.fixedCost < 0) throw new Error('単価は正、固定費・変動費は 0 以上にしてください');
  const unitMargin = o.price - o.variableCost;
  if (unitMargin <= 0) return { feasible: false as const, unitMargin, marginRate: unitMargin / o.price };
  const marginRate = unitMargin / o.price; // 限界利益率
  const need = o.fixedCost + (o.targetProfit ?? 0);
  return {
    feasible: true as const,
    unitMargin,
    marginRate,
    breakEvenUnits: Math.ceil(need / unitMargin - 1e-9), // 端数は切り上げ（1 個足りないと赤字）
    breakEvenSales: need / marginRate,
  };
}
/** 安全余裕率 = (実際の売上 - 損益分岐点売上) / 実際の売上。大きいほど赤字になりにくい */
export const marginOfSafety = (sales: number, breakEvenSales: number) => (sales <= 0 ? null : (sales - breakEvenSales) / sales);
