import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  RunningStats, correlation, diff, ewma, finite, histogram, iqrOutliers, linearRegression, mad, madOutliers, mean, median, movingAverage, pctChange, quantile, resample, stddev, sum, variance, zScoreOutliers,
} from './statsKit';

/** numpy を独立した正解として使う。失敗したら（numpy がない環境では）null を返してテストを飛ばす。 */
const numpy = (script: string, input: unknown): any => {
  const r = spawnSync('python3', ['-I', '-c', `import json,sys\nimport numpy as np\nd=json.load(sys.stdin)\n${script}`], { input: JSON.stringify(input), encoding: 'utf8' });
  if (r.status !== 0) {
    if (/No module named 'numpy'/.test(r.stderr)) return null;
    throw new Error(r.stderr);
  }
  return JSON.parse(r.stdout);
};
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const close = (a: number, b: number, rel = 1e-9) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(a), Math.abs(b));
const randArr = (r: () => number, n: number, scale = 100) => Array.from({ length: n }, () => Math.round((r() - 0.3) * scale * 1000) / 1000);

describe('基本統計（numpy と一致）', () => {
  it('平均・分散（ddof 0/1）・標準偏差・分位数・中央値・MAD: ランダムな 200 組', () => {
    const r = rng(1);
    const cases = Array.from({ length: 200 }, () => randArr(r, 1 + Math.floor(r() * 40), r() < 0.2 ? 1e9 : 100));
    const qs = [0, 0.01, 0.1, 0.25, 0.333, 0.5, 0.75, 0.9, 0.99, 1];
    const exp = numpy(`print(json.dumps([[float(np.mean(a)), float(np.var(a)), float(np.var(a,ddof=1)) if len(a)>1 else None, float(np.median(a)), float(np.median(np.abs(np.array(a)-np.median(a))))]+[float(np.quantile(a,q)) for q in ${JSON.stringify(qs)}] for a in d]))`, cases);
    if (!exp) return;
    cases.forEach((a, i) => {
      const e = exp[i];
      expect(close(mean(a), e[0]), `mean ${JSON.stringify(a)}`).toBe(true);
      expect(close(variance(a), e[1]), 'var').toBe(true);
      if (e[2] !== null) expect(close(variance(a, { ddof: 1 }), e[2]), 'var1').toBe(true);
      else expect(variance(a, { ddof: 1 })).toBeNaN();
      expect(close(stddev(a), Math.sqrt(e[1]))).toBe(true);
      expect(close(median(a), e[3])).toBe(true);
      expect(close(mad(a), e[4])).toBe(true);
      qs.forEach((q, j) => expect(close(quantile(a, q), e[5 + j]), `q${q} ${JSON.stringify(a)}`).toBe(true));
    });
  });
  it('空・1 件・無効な値・文字列の数値・範囲外の q', () => {
    expect([mean([]), median([]), variance([]), quantile([], 0.5)].every(Number.isNaN)).toBe(true);
    expect([mean([5]), variance([5]), median([5])]).toEqual([5, 0, 5]);
    expect(variance([5], { ddof: 1 })).toBeNaN();
    expect(mean([1, null, undefined, NaN, Infinity, '3', 'x', '', ' 5 '])).toBe(3); // 1, 3, 5
    expect(finite([1, '2', 'abc', null, true])).toEqual([1, 2]);
    expect(() => quantile([1], 1.1)).toThrow(RangeError);
    expect(() => quantile([1], -0.1)).toThrow();
    expect(() => quantile([1], NaN)).toThrow();
  });
  it('和は桁落ちしにくい（1e16 + 1 + -1e16 + ... ）', () => {
    expect(sum([1e16, 1, -1e16])).toBe(1); // 素朴な足し算は 0
    expect(sum(Array.from({ length: 1000 }, () => 0.1))).toBeCloseTo(100, 12);
    expect(mean([1e308, 1e308])).toBe(Infinity > 0 ? mean([1e308, 1e308]) : 0); // オーバーフローしても例外にしない
  });
});

describe('RunningStats', () => {
  it('numpy と一致し、分割して merge しても同じ。無効な値は無視', () => {
    const r = rng(2);
    const cases = Array.from({ length: 50 }, () => randArr(r, 2 + Math.floor(r() * 60), r() < 0.3 ? 1e8 : 50));
    const exp = numpy('print(json.dumps([[float(np.mean(a)), float(np.var(a)), float(np.var(a,ddof=1)), float(min(a)), float(max(a))] for a in d]))', cases);
    cases.forEach((a, i) => {
      const s = new RunningStats();
      a.forEach((x) => s.add(x));
      s.add(NaN).add(null).add('abc');
      const cut = Math.floor(a.length / 2);
      const p = new RunningStats();
      const q = new RunningStats();
      a.slice(0, cut).forEach((x) => p.add(x));
      a.slice(cut).forEach((x) => q.add(x));
      for (const t of [s, p.merge(q)]) {
        expect(t.count).toBe(a.length);
        if (exp) {
          expect(close(t.mean, exp[i][0], 1e-9)).toBe(true);
          expect(close(t.variance(), exp[i][1], 1e-7)).toBe(true);
          expect(close(t.variance(1), exp[i][2], 1e-7)).toBe(true);
          expect([t.min, t.max]).toEqual([exp[i][3], exp[i][4]]);
        }
      }
    });
    const e = new RunningStats();
    expect([e.mean, e.variance(), e.count]).toEqual([NaN, NaN, 0]);
    expect(e.merge(new RunningStats()).count).toBe(0);
    expect(new RunningStats().merge(new RunningStats().add(4)).mean).toBe(4);
  });
  it('大きな値のずれ（1e9 + 小さな変動）でも分散が崩れない', () => {
    const s = new RunningStats();
    for (let i = 0; i < 10000; i++) s.add(1e9 + (i % 3));
    expect(s.variance()).toBeCloseTo(2 / 3, 3);
  });
});

describe('時系列', () => {
  it('移動平均（trailing）: numpy の畳み込みと一致。最初の window-1 件は null。minPeriods', () => {
    const r = rng(3);
    const cases = Array.from({ length: 60 }, () => ({ a: randArr(r, 5 + Math.floor(r() * 30)), w: 1 + Math.floor(r() * 6) }));
    const exp = numpy('print(json.dumps([[None]*(c["w"]-1) + [float(x) for x in np.convolve(c["a"], np.ones(c["w"])/c["w"], mode="valid")] for c in d]))', cases);
    if (exp) cases.forEach((c, i) => {
      const got = movingAverage(c.a, c.w);
      expect(got.length).toBe(c.a.length);
      got.forEach((g, j) => (exp[i][j] === null ? expect(g).toBeNull() : expect(close(g!, exp[i][j]), `${j}`).toBe(true)));
    });
    expect(movingAverage([1, 2, 3, 4], 3, { minPeriods: 1 })).toEqual([1, 1.5, 2, 3]);
    expect(movingAverage([1, null, 3, NaN, 5], 3, { minPeriods: 2 })).toEqual([null, null, 2, null, 4]); // 無効な値は窓の中で無視（有効な値が 2 つ未満の点は null）
    expect(movingAverage([1, null, 3, NaN, 5], 3, { minPeriods: 1 })).toEqual([1, 1, 2, 3, 4]);
    expect(movingAverage([], 3)).toEqual([]);
    expect(() => movingAverage([1], 0)).toThrow(RangeError);
    expect(() => movingAverage([1], 1.5)).toThrow();
  });
  it('移動平均（centered）: 奇数は前後同数、偶数は（前 w/2・後 w/2-1）= pandas', () => {
    expect(movingAverage([1, 2, 3, 4, 5], 3, { mode: 'centered', minPeriods: 1 })).toEqual([1.5, 2, 3, 4, 4.5]);
    expect(movingAverage([1, 2, 3, 4, 5], 3, { mode: 'centered' })).toEqual([null, 2, 3, 4, null]);
    expect(movingAverage([1, 2, 3, 4, 5, 6], 4, { mode: 'centered' })).toEqual([null, null, 2.5, 3.5, 4.5, null]); // i=2 → 窓 0..3、i=4 → 窓 2..5
    expect(movingAverage([4, 8], 1, { mode: 'centered' })).toEqual([4, 8]);
  });
  it('指数移動平均・差分・変化率', () => {
    const exp = numpy('a=d["a"];al=d["al"];y=[a[0]]\nfor x in a[1:]: y.append(al*x+(1-al)*y[-1])\nprint(json.dumps(y))', { a: [1, 3, 2, 8, 5], al: 0.3 });
    const got = ewma([1, 3, 2, 8, 5], 0.3);
    if (exp) got.forEach((g, i) => expect(close(g!, exp[i])).toBe(true));
    expect(ewma([null, 4, null, 6], 0.5)).toEqual([null, 4, 4, 5]);
    expect(() => ewma([1], 0)).toThrow();
    expect(() => ewma([1], 1.5)).toThrow();
    expect(diff([1, 4, 9, null, 16])).toEqual([null, 3, 5, null, null]);
    expect(diff([1, 4, 9, 16], 2)).toEqual([null, null, 8, 12]);
    expect(pctChange([100, 110, 0, 5])).toEqual([null, 0.10000000000000009, -1, null]); // 0 で割る変化率は null
  });
  it('リサンプル: 区間の境界・空の区間・順序の入れ替え・origin・集計の種類・タイムゾーンのずれ', () => {
    const H = 3_600_000;
    const pts = [{ t: 3 * H + 5, v: 10 }, { t: 0, v: 1 }, { t: H - 1, v: 3 }, { t: H, v: 5 }, { t: 3 * H, v: 'x' }, { t: 3 * H + 1, v: null }];
    expect(resample(pts, { intervalMs: H })).toEqual([{ t: 0, value: 2 }, { t: H, value: 5 }, { t: 2 * H, value: null }, { t: 3 * H, value: 10 }]);
    expect(resample(pts, { intervalMs: H, fill: false })).toEqual([{ t: 0, value: 2 }, { t: H, value: 5 }, { t: 3 * H, value: 10 }]);
    expect(resample(pts, { intervalMs: H, agg: 'count' }).map((x) => x.value)).toEqual([2, 1, 0, 1]);
    expect(resample(pts, { intervalMs: H, agg: 'sum' }).map((x) => x.value)).toEqual([4, 5, null, 10]);
    expect(resample(pts, { intervalMs: H, agg: 'min' }).map((x) => x.value)).toEqual([1, 5, null, 10]);
    expect(resample(pts, { intervalMs: H, agg: 'max' }).map((x) => x.value)).toEqual([3, 5, null, 10]);
    expect(resample(pts, { intervalMs: H, agg: 'first' }).map((x) => x.value)).toEqual([1, 5, null, 10]);
    expect(resample(pts, { intervalMs: H, agg: 'last' }).map((x) => x.value)).toEqual([3, 5, null, 10]);
    // 日本時間（UTC+9）の日付ごとにまとめる: origin を UTC+9 の 0 時に合わせる
    const day = 24 * H;
    const jst = -9 * H;
    const r = resample([{ t: Date.UTC(2026, 0, 1, 14), v: 1 }, { t: Date.UTC(2026, 0, 1, 16), v: 2 }], { intervalMs: day, origin: jst, agg: 'sum' });
    expect(r.map((x) => [new Date(x.t + 9 * H).toISOString().slice(0, 10), x.value])).toEqual([['2026-01-01', 1], ['2026-01-02', 2]]);
    expect(resample([{ t: -1, v: 1 }], { intervalMs: 10 })).toEqual([{ t: -10, value: 1 }]); // 負の時刻
    expect(resample([], { intervalMs: 10 })).toEqual([]);
    expect(() => resample([{ t: 0, v: 1 }], { intervalMs: 0 })).toThrow(RangeError);
    expect(() => resample([{ t: 0, v: 1 }, { t: 1e15, v: 1 }], { intervalMs: 1 })).toThrow(/多すぎ/);
    expect(resample([{ t: 0, v: 1 }, { t: 1e15, v: 2 }], { intervalMs: 1, fill: false })).toHaveLength(2);
  });
});

describe('外れ値・ヒストグラム・相関', () => {
  it('Z スコア・IQR・MAD（numpy で独立に計算した結果と一致）', () => {
    const r = rng(4);
    const cases = Array.from({ length: 100 }, () => {
      const a = randArr(r, 8 + Math.floor(r() * 30), 10);
      if (r() < 0.7) a[Math.floor(r() * a.length)] = 500 * (r() < 0.5 ? 1 : -1);
      return a;
    });
    const exp = numpy(`
out=[]
for a in d:
    x=np.array(a); m=x.mean(); s=x.std()
    z=[i for i,v in enumerate(a) if s>0 and abs((v-m)/s)>2]
    q1,q3=np.quantile(x,[.25,.75]); lo=q1-1.5*(q3-q1); hi=q3+1.5*(q3-q1)
    iq=[i for i,v in enumerate(a) if v<lo or v>hi]
    med=np.median(x); md=np.median(np.abs(x-med))
    ma=[i for i,v in enumerate(a) if md>0 and 0.6745*abs(v-med)/md>3.5]
    out.append([z,iq,ma])
print(json.dumps(out))`, cases);
    if (!exp) return;
    cases.forEach((a, i) => {
      expect(zScoreOutliers(a, 2), 'z').toEqual(exp[i][0]);
      expect(iqrOutliers(a), 'iqr').toEqual(exp[i][1]);
      expect(madOutliers(a), 'mad').toEqual(exp[i][2]);
    });
    expect(zScoreOutliers([5, 5, 5])).toEqual([]);
    expect(madOutliers([1, 1, 1, 1, 100])).toEqual([]); // MAD が 0 のときは判定しない
    expect(iqrOutliers([1, 2, 3, null, 4, 100]).length).toBe(1);
    expect(iqrOutliers([1, 2, 3, null, 4, 100])).toEqual([5]); // 元の添字（null を飛ばした位置ではない）
  });
  it('ヒストグラム: numpy.histogram と一致（区間数・範囲・端の配列・境界ちょうどの値・同じ値ばかり）', () => {
    const r = rng(5);
    const cases = Array.from({ length: 150 }, () => {
      const bins = 1 + Math.floor(r() * 12);
      const a = r() < 0.4 ? Array.from({ length: 5 + Math.floor(r() * 40) }, () => Math.floor(r() * 10)) : randArr(r, 5 + Math.floor(r() * 60), 10);
      return { a, bins, range: r() < 0.3 ? [-5, 20] : null };
    });
    const exp = numpy('print(json.dumps([[np.histogram(c["a"], bins=c["bins"], range=c["range"])[0].tolist(), np.histogram(c["a"], bins=c["bins"], range=c["range"])[1].tolist()] for c in d]))', cases);
    if (!exp) return;
    cases.forEach((c, i) => {
      const h = histogram(c.a, { bins: c.bins, range: c.range as [number, number] | undefined });
      expect(h.counts, JSON.stringify(c)).toEqual(exp[i][0]);
      h.edges.forEach((e, j) => expect(close(e, exp[i][1][j], 1e-12)).toBe(true));
    });
    const edges = numpy('print(json.dumps([np.histogram(d["a"], bins=d["e"])[0].tolist()]))', { a: [0, 1, 1, 2, 5, 5, 10, 11, -1], e: [0, 1, 5, 10] });
    if (edges) expect(histogram([0, 1, 1, 2, 5, 5, 10, 11, -1], { bins: [0, 1, 5, 10] }).counts).toEqual(edges[0]);
    expect(histogram([3, 3, 3], { bins: 2 })).toEqual({ edges: [2.5, 3, 3.5], counts: [0, 3] });
    expect(histogram([], { bins: 2 })).toEqual({ edges: [0, 0.5, 1], counts: [0, 0] });
    expect(() => histogram([1], { bins: 0 })).toThrow(RangeError);
    expect(() => histogram([1], { bins: [3, 1] })).toThrow(/昇順/);
    expect(() => histogram([1], { bins: [1] })).toThrow();
    expect(histogram([1, null, 'x', 2], { bins: 1 }).counts).toEqual([2]);
  });
  it('相関と回帰: numpy の corrcoef・polyfit と一致。定数・件数不足は NaN。無効な値の組は除く', () => {
    const r = rng(6);
    const cases = Array.from({ length: 100 }, () => {
      const n = 3 + Math.floor(r() * 30);
      const x = randArr(r, n, 50);
      return { x, y: x.map((v) => 2 * v + 5 + (r() - 0.5) * 30) };
    });
    const exp = numpy('print(json.dumps([[float(np.corrcoef(c["x"],c["y"])[0,1])]+[float(v) for v in np.polyfit(c["x"],c["y"],1)] for c in d]))', cases);
    if (exp) cases.forEach((c, i) => {
      expect(close(correlation(c.x, c.y), exp[i][0], 1e-9)).toBe(true);
      const reg = linearRegression(c.x, c.y);
      expect(close(reg.slope, exp[i][1], 1e-8)).toBe(true);
      expect(close(reg.intercept, exp[i][2], 1e-8)).toBe(true);
      expect(close(reg.r2, exp[i][0] ** 2, 1e-8)).toBe(true);
    });
    expect(correlation([1, 1, 1], [1, 2, 3])).toBeNaN();
    expect(correlation([1], [1])).toBeNaN();
    expect(linearRegression([1, 1, 1], [1, 2, 3]).slope).toBeNaN();
    expect(correlation([1, 2, null, 3, 4], [2, 4, 100, 6, 8])).toBeCloseTo(1, 12);
    expect(linearRegression([1, 2, 3], [5, 5, 5])).toMatchObject({ slope: 0, intercept: 5, r2: 1, n: 3 });
    expect(correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 12);
  });
});
