/**
 * 管理図（SPC）。製造・検査・運用の品質を「普段のばらつき」と「異常」に分ける。
 * X̄-R 管理図（サブグループ n=2〜10）・個別値 I-MR 管理図・不良率 p 管理図の限界線と、ウェスタン・エレクトリック則の異常判定。外部ライブラリ不要。
 */
// n=2..10 の係数（JIS Z 9021 / Shewhart の表）
const A2 = [0, 0, 1.88, 1.023, 0.729, 0.577, 0.483, 0.419, 0.373, 0.337, 0.308];
const D3 = [0, 0, 0, 0, 0, 0, 0, 0.076, 0.136, 0.184, 0.223];
const D4 = [0, 0, 3.267, 2.574, 2.282, 2.114, 2.004, 1.924, 1.864, 1.816, 1.777];
export type Limits = { center: number; ucl: number; lcl: number };
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

/** X̄-R 管理図の限界線。groups は各サブグループの測定値（全グループ同じ n、2〜10） */
export function xbarRLimits(groups: number[][]): { xbar: Limits; range: Limits; n: number } {
  const n = groups[0]?.length ?? 0;
  if (n < 2 || n > 10 || groups.length < 2 || groups.some((g) => g.length !== n)) throw new RangeError('サブグループは 2 組以上で、各 2〜10 個の同じ大きさにしてください');
  const xbars = groups.map(mean);
  const ranges = groups.map((g) => Math.max(...g) - Math.min(...g));
  const xbarbar = mean(xbars), rbar = mean(ranges);
  return {
    n,
    xbar: { center: xbarbar, ucl: xbarbar + A2[n]! * rbar, lcl: xbarbar - A2[n]! * rbar },
    range: { center: rbar, ucl: D4[n]! * rbar, lcl: D3[n]! * rbar },
  };
}
/** 個別値 I-MR 管理図の I 側の限界線（移動範囲の平均 × 2.66） */
export function individualsLimits(values: number[]): Limits {
  if (values.length < 3) throw new RangeError('3 点以上必要です');
  const mr = values.slice(1).map((v, i) => Math.abs(v - values[i]!));
  const c = mean(values), mrbar = mean(mr);
  return { center: c, ucl: c + 2.66 * mrbar, lcl: c - 2.66 * mrbar };
}
/** p 管理図（不良率）。sizes[i] は i 番目の検査数、defects[i] は不良数。限界線は検査数ごとに変わる */
export function pChart(defects: number[], sizes: number[]): { pbar: number; points: { p: number; ucl: number; lcl: number; out: boolean }[] } {
  if (defects.length !== sizes.length || !defects.length) throw new RangeError('不良数と検査数の長さが合いません');
  if (sizes.some((n) => !(n > 0)) || defects.some((d, i) => d < 0 || d > sizes[i]!)) throw new RangeError('検査数は正、不良数は 0〜検査数にしてください');
  const pbar = defects.reduce((a, b) => a + b, 0) / sizes.reduce((a, b) => a + b, 0);
  return {
    pbar,
    points: defects.map((d, i) => {
      const half = 3 * Math.sqrt((pbar * (1 - pbar)) / sizes[i]!);
      const ucl = Math.min(1, pbar + half), lcl = Math.max(0, pbar - half);
      const p = d / sizes[i]!;
      return { p, ucl, lcl, out: p > ucl || p < lcl };
    }),
  };
}

export type Violation = { index: number; rule: 1 | 2 | 3 | 4; detail: string };
/**
 * ウェスタン・エレクトリック則（σ は (UCL - 中心線) / 3）:
 * 1: 1 点が 3σ の外 / 2: 連続 3 点中 2 点が同じ側で 2σ の外 / 3: 連続 5 点中 4 点が同じ側で 1σ の外 / 4: 連続 8 点が中心線の同じ側
 */
export function detectViolations(values: number[], limits: Limits): Violation[] {
  const sigma = (limits.ucl - limits.center) / 3;
  if (!(sigma > 0)) return [];
  const z = values.map((v) => (v - limits.center) / sigma);
  const out: Violation[] = [];
  const count = (from: number, to: number, pred: (x: number) => boolean) => z.slice(from, to + 1).filter(pred).length;
  z.forEach((x, i) => {
    if (Math.abs(x) > 3) out.push({ index: i, rule: 1, detail: '3σ の外' });
    if (i >= 2) for (const s of [1, -1]) if (z[i]! * s > 2 && count(i - 2, i, (v) => v * s > 2) >= 2) out.push({ index: i, rule: 2, detail: '3 点中 2 点が 2σ の外' });
    if (i >= 4) for (const s of [1, -1]) if (z[i]! * s > 1 && count(i - 4, i, (v) => v * s > 1) >= 4) out.push({ index: i, rule: 3, detail: '5 点中 4 点が 1σ の外' });
    if (i >= 7 && (z.slice(i - 7, i + 1).every((v) => v > 0) || z.slice(i - 7, i + 1).every((v) => v < 0))) out.push({ index: i, rule: 4, detail: '8 点連続で中心線の同じ側' });
  });
  return out;
}
