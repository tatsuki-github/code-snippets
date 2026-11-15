// 基本統計・移動平均・外れ値・ヒストグラム・時間のリサンプリング・相関と回帰。null・NaN・Infinity は無視する（数が足りなければ NaN）。

/** 有限の数だけを取り出す（文字列の数値は数にする。null・undefined・NaN・Infinity は捨てる）。 */
export const finite = (values: ArrayLike<unknown>): number[] => {
  const out: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
};
/** Neumaier 法の和（大きな値と小さな値が混ざっても桁落ちしにくい）。 */
export const sum = (values: ArrayLike<unknown>): number => {
  let s = 0;
  let c = 0;
  for (const v of finite(values)) {
    const t = s + v;
    c += Math.abs(s) >= Math.abs(v) ? s - t + v : v - t + s;
    s = t;
  }
  return s + c;
};
export const mean = (values: ArrayLike<unknown>): number => {
  const v = finite(values);
  return v.length ? sum(v) / v.length : NaN;
};
/** 分散。ddof=0 が母分散、ddof=1 が不偏分散。2 パスで計算する。 */
export const variance = (values: ArrayLike<unknown>, { ddof = 0 }: { ddof?: number } = {}): number => {
  const v = finite(values);
  if (v.length - ddof <= 0) return NaN;
  const m = mean(v);
  return sum(v.map((x) => (x - m) ** 2)) / (v.length - ddof);
};
export const stddev = (values: ArrayLike<unknown>, o: { ddof?: number } = {}): number => Math.sqrt(variance(values, o));
/** 分位数（q は 0〜1）。numpy の既定（線形補間）と同じ。 */
export const quantile = (values: ArrayLike<unknown>, q: number): number => {
  if (!(q >= 0 && q <= 1)) throw new RangeError('q は 0〜1 にしてください');
  const v = finite(values).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const pos = (v.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return v[lo]! + (v[hi]! - v[lo]!) * (pos - lo);
};
export const median = (values: ArrayLike<unknown>): number => quantile(values, 0.5);
/** 中央絶対偏差（中央値からのずれの中央値）。 */
export const mad = (values: ArrayLike<unknown>): number => {
  const v = finite(values);
  const m = median(v);
  return median(v.map((x) => Math.abs(x - m)));
};

/** 1 件ずつ足して、メモリ一定で平均・分散・最小・最大を出す（Welford 法）。merge で並列に集めた結果を合わせられる。 */
export class RunningStats {
  count = 0;
  min = Infinity;
  max = -Infinity;
  private m = 0;
  private m2 = 0;
  add(x: unknown): this {
    const [n] = finite([x]);
    if (n === undefined) return this;
    this.count++;
    const d = n - this.m;
    this.m += d / this.count;
    this.m2 += d * (n - this.m);
    if (n < this.min) this.min = n;
    if (n > this.max) this.max = n;
    return this;
  }
  merge(o: RunningStats): this {
    if (!o.count) return this;
    const n = this.count + o.count;
    const d = o.m - this.m;
    this.m2 += o.m2 + (d * d * this.count * o.count) / n;
    this.m += (d * o.count) / n;
    this.count = n;
    this.min = Math.min(this.min, o.min);
    this.max = Math.max(this.max, o.max);
    return this;
  }
  get mean(): number {
    return this.count ? this.m : NaN;
  }
  variance(ddof = 0): number {
    return this.count - ddof > 0 ? this.m2 / (this.count - ddof) : NaN;
  }
  stddev(ddof = 0): number {
    return Math.sqrt(this.variance(ddof));
  }
}

// ---------------------------------------------------------------- 時系列
export interface MovingOptions {
  /** 'trailing' は「その点とそれ以前」の窓、'centered' は前後に広げた窓。 */
  mode?: 'trailing' | 'centered';
  /** 窓の中の有効な値がこの数に満たない点は null。既定は window（pandas の rolling と同じ）。 */
  minPeriods?: number;
}
/** 移動平均。null・NaN は窓の中で無視する。 */
export const movingAverage = (values: ArrayLike<unknown>, window: number, { mode = 'trailing', minPeriods = window }: MovingOptions = {}): (number | null)[] => {
  if (!Number.isInteger(window) || window < 1) throw new RangeError('window は 1 以上の整数にしてください');
  const xs = Array.from({ length: values.length }, (_, i) => finite([values[i]])[0]);
  const out: (number | null)[] = [];
  for (let i = 0; i < xs.length; i++) {
    const lo = mode === 'trailing' ? i - window + 1 : i - Math.floor(window / 2);
    const hi = mode === 'trailing' ? i : i - Math.floor(window / 2) + window - 1;
    const w = xs.slice(Math.max(0, lo), Math.min(xs.length - 1, hi) + 1).filter((x): x is number => x !== undefined);
    out.push(w.length >= minPeriods && w.length > 0 ? sum(w) / w.length : null);
  }
  return out;
};
/** 指数移動平均（adjust=false: y0 = x0、y[t] = α·x[t] + (1-α)·y[t-1]）。無効な値は前の値を引き継ぐ。 */
export const ewma = (values: ArrayLike<unknown>, alpha: number): (number | null)[] => {
  if (!(alpha > 0 && alpha <= 1)) throw new RangeError('alpha は 0 より大きく 1 以下にしてください');
  let prev: number | null = null;
  return Array.from({ length: values.length }, (_, i) => {
    const [x] = finite([values[i]]);
    if (x !== undefined) prev = prev === null ? x : alpha * x + (1 - alpha) * prev;
    return prev;
  });
};
export const diff = (values: ArrayLike<unknown>, lag = 1): (number | null)[] =>
  Array.from({ length: values.length }, (_, i) => {
    const [a] = finite([values[i]]);
    const [b] = i >= lag ? finite([values[i - lag]]) : [];
    return a !== undefined && b !== undefined ? a - b : null;
  });
export const pctChange = (values: ArrayLike<unknown>, lag = 1): (number | null)[] =>
  Array.from({ length: values.length }, (_, i) => {
    const [a] = finite([values[i]]);
    const [b] = i >= lag ? finite([values[i - lag]]) : [];
    return a !== undefined && b !== undefined && b !== 0 ? a / b - 1 : null;
  });

export interface Point {
  /** ミリ秒の時刻。 */
  t: number;
  v: unknown;
}
export type ResampleAgg = 'mean' | 'sum' | 'count' | 'min' | 'max' | 'first' | 'last';
/** 時刻を等間隔の区間にまとめる。区間の開始は origin + k·intervalMs。値のない区間は null（count は 0）。入力の順序は問わない。 */
export const resample = (points: Point[], { intervalMs, agg = 'mean', origin = 0, fill = true }: { intervalMs: number; agg?: ResampleAgg; origin?: number; fill?: boolean }): { t: number; value: number | null }[] => {
  if (!(intervalMs > 0) || !Number.isFinite(intervalMs)) throw new RangeError('intervalMs は正の数にしてください');
  const sorted = points.filter((p) => Number.isFinite(p.t)).sort((a, b) => a.t - b.t);
  if (!sorted.length) return [];
  const bucket = (t: number) => Math.floor((t - origin) / intervalMs);
  const buckets = new Map<number, number[]>();
  for (const p of sorted) {
    const [v] = finite([p.v]);
    const k = bucket(p.t);
    const arr = buckets.get(k) ?? buckets.set(k, []).get(k)!;
    if (v !== undefined) arr.push(v);
  }
  const first = bucket(sorted[0]!.t);
  const last = bucket(sorted.at(-1)!.t);
  if (fill && !(last - first <= 10_000_000)) throw new RangeError('区間の数が多すぎます（intervalMs を大きくするか、fill: false にしてください）'); // 配列を作る前に確かめる
  const keys = fill ? Array.from({ length: last - first + 1 }, (_, i) => first + i) : [...buckets.keys()];
  return keys.map((k) => {
    const vs = buckets.get(k) ?? [];
    let value: number | null;
    switch (agg) {
      case 'count': value = vs.length; break;
      case 'sum': value = vs.length ? sum(vs) : null; break;
      case 'mean': value = vs.length ? sum(vs) / vs.length : null; break;
      case 'min': value = vs.length ? Math.min(...vs) : null; break;
      case 'max': value = vs.length ? Math.max(...vs) : null; break;
      case 'first': value = vs.length ? vs[0]! : null; break;
      case 'last': value = vs.length ? vs.at(-1)! : null; break;
    }
    return { t: origin + k * intervalMs, value };
  });
};

// ---------------------------------------------------------------- 外れ値・分布
/** Z スコアが ±threshold を超える位置（添字）。標準偏差が 0 なら空。外れ値自体が平均・標準偏差を引っ張る点に注意（madOutliers のほうが頑健）。 */
export const zScoreOutliers = (values: ArrayLike<unknown>, threshold = 3): number[] => {
  const xs = Array.from({ length: values.length }, (_, i) => finite([values[i]])[0]);
  const f = xs.filter((x): x is number => x !== undefined);
  const m = mean(f);
  const s = stddev(f);
  return s > 0 ? xs.flatMap((x, i) => (x !== undefined && Math.abs((x - m) / s) > threshold ? [i] : [])) : [];
};
/** 四分位範囲（IQR）の k 倍の外側にある位置。 */
export const iqrOutliers = (values: ArrayLike<unknown>, k = 1.5): number[] => {
  const xs = Array.from({ length: values.length }, (_, i) => finite([values[i]])[0]);
  const f = xs.filter((x): x is number => x !== undefined);
  const q1 = quantile(f, 0.25);
  const q3 = quantile(f, 0.75);
  const lo = q1 - k * (q3 - q1);
  const hi = q3 + k * (q3 - q1);
  return xs.flatMap((x, i) => (x !== undefined && (x < lo || x > hi) ? [i] : []));
};
/** 修正 Z スコア（0.6745·|x − 中央値| / MAD）が threshold を超える位置。外れ値に引っ張られにくい。 */
export const madOutliers = (values: ArrayLike<unknown>, threshold = 3.5): number[] => {
  const xs = Array.from({ length: values.length }, (_, i) => finite([values[i]])[0]);
  const f = xs.filter((x): x is number => x !== undefined);
  const med = median(f);
  const m = mad(f);
  if (!(m > 0)) return [];
  return xs.flatMap((x, i) => (x !== undefined && (0.6745 * Math.abs(x - med)) / m > threshold ? [i] : []));
};
/** ヒストグラム。numpy.histogram と同じ（等幅の区間・最後の区間だけ右端を含む・すべて同じ値なら ±0.5 の幅）。bins は区間の数か、区間の端の配列。 */
export const histogram = (values: ArrayLike<unknown>, { bins = 10, range }: { bins?: number | number[]; range?: [number, number] } = {}): { edges: number[]; counts: number[] } => {
  const f = finite(values);
  let edges: number[];
  if (Array.isArray(bins)) {
    edges = bins;
    if (edges.length < 2 || edges.some((e, i) => !Number.isFinite(e) || (i > 0 && e < edges[i - 1]!))) throw new RangeError('bins の端は 2 つ以上で、昇順にしてください');
  } else {
    if (!Number.isInteger(bins) || bins < 1) throw new RangeError('bins は 1 以上の整数にしてください');
    let [lo, hi] = range ?? (f.length ? [Math.min(...f), Math.max(...f)] : [0, 1]);
    if (lo === hi) {
      lo -= 0.5;
      hi += 0.5;
    }
    edges = Array.from({ length: bins + 1 }, (_, i) => lo + ((hi - lo) * i) / bins);
    edges[bins] = hi;
  }
  const counts = new Array<number>(edges.length - 1).fill(0);
  const last = edges.length - 1;
  for (const v of f) {
    if (v < edges[0]! || v > edges[last]!) continue;
    let lo = 0;
    let hi = last;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (v >= edges[mid]!) lo = mid;
      else hi = mid;
    }
    counts[lo]!++; // v が最後の端と等しいときは、最後の区間に入る
  }
  return { edges, counts };
};

/** ピアソンの相関係数。どちらかが定数なら NaN。無効な値を含む組は除く。 */
export const correlation = (x: ArrayLike<unknown>, y: ArrayLike<unknown>): number => {
  const { a, b } = pairs(x, y);
  if (a.length < 2) return NaN;
  const ma = mean(a);
  const mb = mean(b);
  const sab = sum(a.map((v, i) => (v - ma) * (b[i]! - mb)));
  const saa = sum(a.map((v) => (v - ma) ** 2));
  const sbb = sum(b.map((v) => (v - mb) ** 2));
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : NaN;
};
/** 最小二乗の直線 y = slope·x + intercept と決定係数 r2。 */
export const linearRegression = (x: ArrayLike<unknown>, y: ArrayLike<unknown>): { slope: number; intercept: number; r2: number; n: number } => {
  const { a, b } = pairs(x, y);
  const n = a.length;
  const ma = mean(a);
  const mb = mean(b);
  const sxx = sum(a.map((v) => (v - ma) ** 2));
  const sxy = sum(a.map((v, i) => (v - ma) * (b[i]! - mb)));
  if (n < 2 || !(sxx > 0)) return { slope: NaN, intercept: NaN, r2: NaN, n };
  const slope = sxy / sxx;
  const intercept = mb - slope * ma;
  const syy = sum(b.map((v) => (v - mb) ** 2));
  const r2 = syy > 0 ? (sxy * sxy) / (sxx * syy) : 1;
  return { slope, intercept, r2, n };
};
const pairs = (x: ArrayLike<unknown>, y: ArrayLike<unknown>): { a: number[]; b: number[] } => {
  const a: number[] = [];
  const b: number[] = [];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const [p] = finite([x[i]]);
    const [q] = finite([y[i]]);
    if (p !== undefined && q !== undefined) {
      a.push(p);
      b.push(q);
    }
  }
  return { a, b };
};
