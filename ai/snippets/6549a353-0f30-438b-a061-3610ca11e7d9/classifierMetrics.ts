/**
 * LLM の分類（問い合わせの振り分け・感情・要否判定）を正解ラベルと比べて評価する
 *
 * - 混同行列、ラベルごとの適合率（precision）・再現率（recall）・F1・件数、正解率、マクロ平均・加重平均
 * - Cohen の κ（偶然の一致を除いた一致度。LLM と人、人と人の判定のばらつきを見る）
 * - 「判定保留（abstain）」を許す分類では、カバー率（答えた割合）と答えた中での正解率を分けて出す
 * - 正解率の 95% 信頼区間（Wilson）。2 つのプロンプト・モデルを同じデータで比べる McNemar 検定（差が偶然かどうか）
 * - 予測の表記ゆれ（"請求。" "請求 " "Billing"）は normalize で正規化してから比べる
 */

export interface MetricsOptions {
  /** 判定保留を表す予測値（数えずにカバー率に反映する） */
  abstain?: string[];
  normalize?: (label: string) => string;
  /** ラベルの一覧（予測に出なかったラベルも表に出す） */
  labels?: string[];
}

export interface LabelMetrics {
  label: string;
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;
const defaultNormalize = (s: string) => s.normalize('NFKC').trim().replace(/[。．.、,]+$/, '');

export function evaluate(gold: string[], predicted: string[], opts: MetricsOptions = {}) {
  if (gold.length !== predicted.length) throw new RangeError(`正解 ${gold.length} 件と予測 ${predicted.length} 件の数が違います`);
  const norm = opts.normalize ?? defaultNormalize;
  const abstain = new Set((opts.abstain ?? []).map(norm));
  const g = gold.map(norm);
  const p = predicted.map(norm);
  const labels = [...new Set([...(opts.labels ?? []).map(norm), ...g, ...p.filter((x) => !abstain.has(x))])].sort();
  const idx = new Map(labels.map((l, i) => [l, i]));
  const matrix = labels.map(() => labels.map(() => 0));
  let answered = 0;
  let correct = 0;
  for (let i = 0; i < g.length; i++) {
    if (abstain.has(p[i]!)) continue;
    answered++;
    if (g[i] === p[i]) correct++;
    matrix[idx.get(g[i]!)!]![idx.get(p[i]!)!]!++;
  }
  const perLabel: LabelMetrics[] = labels.map((l, i) => {
    const tp = matrix[i]![i]!;
    const predictedAs = matrix.reduce((s, row) => s + row[i]!, 0);
    const actual = g.filter((x) => x === l).length;
    const precision = predictedAs ? tp / predictedAs : 0;
    const recall = actual ? tp / actual : 0; // 保留した分は取りこぼしとして数える
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    return { label: l, precision: r4(precision), recall: r4(recall), f1: r4(f1), support: actual };
  });
  const withSupport = perLabel.filter((m) => m.support > 0);
  const macro = (k: 'precision' | 'recall' | 'f1') => r4(withSupport.reduce((s, m) => s + m[k], 0) / (withSupport.length || 1));
  const weighted = (k: 'precision' | 'recall' | 'f1') => r4(withSupport.reduce((s, m) => s + m[k] * m.support, 0) / (g.length || 1));
  return {
    labels,
    matrix,
    perLabel,
    accuracy: r4(g.length ? correct / g.length : 0),
    coverage: r4(g.length ? answered / g.length : 0),
    accuracyWhenAnswered: r4(answered ? correct / answered : 0),
    macro: { precision: macro('precision'), recall: macro('recall'), f1: macro('f1') },
    weighted: { precision: weighted('precision'), recall: weighted('recall'), f1: weighted('f1') },
    accuracyCI95: wilson(correct, g.length),
    kappa: cohensKappa(g, p.map((x) => (abstain.has(x) ? '\u0000abstain' : x))),
  };
}

/** 2 人（または人と LLM）の判定の一致度。1 = 完全一致、0 = 偶然と同じ */
export function cohensKappa(a: string[], b: string[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  const n = a.length;
  let agree = 0;
  const ca = new Map<string, number>();
  const cb = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    if (a[i] === b[i]) agree++;
    ca.set(a[i]!, (ca.get(a[i]!) ?? 0) + 1);
    cb.set(b[i]!, (cb.get(b[i]!) ?? 0) + 1);
  }
  const po = agree / n;
  let pe = 0;
  for (const [k, v] of ca) pe += (v / n) * ((cb.get(k) ?? 0) / n);
  return pe === 1 ? 1 : r4((po - pe) / (1 - pe));
}

/** 割合の 95% 信頼区間（Wilson 法。件数が少ないときも 0〜1 に収まる） */
export function wilson(successes: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const ph = successes / n;
  const denom = 1 + (z * z) / n;
  const center = (ph + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((ph * (1 - ph)) / n + (z * z) / (4 * n * n))) / denom;
  return [r4(Math.max(0, center - half)), r4(Math.min(1, center + half))];
}

/**
 * McNemar 検定: 同じデータで A と B の正誤が分かれた件数（A だけ正解 b、B だけ正解 c）から、差が偶然かを調べる。
 * 連続補正つきのカイ二乗（自由度 1）の p 値。件数が少ない（b + c < 25）ときは正確な二項検定
 */
export function mcnemar(gold: string[], a: string[], b: string[], normalize: (s: string) => string = defaultNormalize) {
  let onlyA = 0;
  let onlyB = 0;
  for (let i = 0; i < gold.length; i++) {
    const g = normalize(gold[i]!);
    const okA = normalize(a[i]!) === g;
    const okB = normalize(b[i]!) === g;
    if (okA && !okB) onlyA++;
    if (okB && !okA) onlyB++;
  }
  const n = onlyA + onlyB;
  let p: number;
  if (n === 0) p = 1;
  else if (n < 25) {
    // 二項分布 B(n, 0.5) の両側
    const k = Math.min(onlyA, onlyB);
    let tail = 0;
    let coef = 1;
    for (let i = 0; i <= k; i++) {
      if (i > 0) coef = (coef * (n - i + 1)) / i;
      tail += coef;
    }
    p = Math.min(1, (2 * tail) / 2 ** n);
  } else {
    const chi = (Math.abs(onlyA - onlyB) - 1) ** 2 / n;
    p = chiSquare1Sf(chi);
  }
  return { onlyA, onlyB, pValue: r4(p), significant: p < 0.05 };
}

/** 自由度 1 のカイ二乗分布の上側確率 = erfc(sqrt(x / 2)) */
function chiSquare1Sf(x: number): number {
  const z = Math.sqrt(x / 2);
  // erfc の近似（Numerical Recipes の erfcc、誤差 1.2e-7）
  const t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return r;
}

/** 表示幅（全角 2・半角 1） */
export const displayWidth = (s: string) => [...s].reduce((n, ch) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]/.test(ch) ? 2 : 1), 0);
const padEndW = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - displayWidth(s)));
const padStartW = (s: string, w: number) => ' '.repeat(Math.max(0, w - displayWidth(s))) + s;

/** 混同行列を表の文字列にする（レポート用。全角のラベルでも列がそろう） */
export function formatConfusion(labels: string[], matrix: number[][]): string {
  const corner = '正解＼予測';
  const first = Math.max(displayWidth(corner), ...labels.map(displayWidth)) + 1;
  const w = Math.max(6, ...labels.map((l) => displayWidth(l) + 1), ...matrix.flat().map((n) => String(n).length + 1));
  const head = padEndW(corner, first) + labels.map((l) => padStartW(l, w)).join('');
  return [head, ...matrix.map((row, i) => padEndW(labels[i]!, first) + row.map((n) => padStartW(String(n), w)).join(''))].join('\n');
}
