/**
 * 時系列データの集約（ロールアップ）と間引き（ダウンサンプリング）。センサー・メトリクス・株価・アクセス数を、
 * 一定の時間幅（分・時・日）ごとの平均・最小・最大・件数・合計・最後の値にまとめる。グラフ用に形を保って N 点へ間引く（LTTB 法）。外部ライブラリ不要。
 */
export type Point = { t: number; v: number }; // t: ms
export type Bucket = { start: number; count: number; sum: number; avg: number; min: number; max: number; first: number; last: number };

/**
 * 時間幅 widthMs ごとにまとめる。bucket の開始は t を widthMs で切り捨てた時刻（offsetMs で日本時間の日境界などへずらせる）。
 * fillEmpty: データの無い幅も count 0 で埋める（グラフの欠けを見せたいとき）。入力の並びは問わない。
 */
export function rollup(points: Point[], widthMs: number, o: { offsetMs?: number; fillEmpty?: boolean } = {}): Bucket[] {
  if (!(widthMs > 0)) throw new RangeError('widthMs は正の数にしてください');
  const off = o.offsetMs ?? 0;
  const sorted = [...points].filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v)).sort((a, b) => a.t - b.t);
  const map = new Map<number, Bucket>();
  for (const p of sorted) {
    const start = Math.floor((p.t - off) / widthMs) * widthMs + off;
    const b = map.get(start);
    if (!b) map.set(start, { start, count: 1, sum: p.v, avg: p.v, min: p.v, max: p.v, first: p.v, last: p.v });
    else { b.count++; b.sum += p.v; b.min = Math.min(b.min, p.v); b.max = Math.max(b.max, p.v); b.last = p.v; b.avg = b.sum / b.count; }
  }
  const out = [...map.values()];
  if (o.fillEmpty && out.length > 1) {
    const filled: Bucket[] = [];
    for (let s = out[0]!.start, i = 0; s <= out.at(-1)!.start; s += widthMs) {
      if (out[i] && out[i]!.start === s) filled.push(out[i++]!);
      else filled.push({ start: s, count: 0, sum: 0, avg: NaN, min: NaN, max: NaN, first: NaN, last: NaN });
    }
    return filled;
  }
  return out;
}

/** LTTB（Largest Triangle Three Buckets）: 見た目の形（山と谷）を保ったまま threshold 点へ間引く。先頭と末尾は必ず残す */
export function downsample(points: Point[], threshold: number): Point[] {
  if (!Number.isInteger(threshold) || threshold < 2) throw new RangeError('threshold は 2 以上の整数にしてください');
  const data = [...points].sort((a, b) => a.t - b.t);
  if (data.length <= threshold) return data;
  const out: Point[] = [data[0]!];
  const every = (data.length - 2) / (threshold - 2);
  let a = 0;
  for (let i = 0; i < threshold - 2; i++) {
    // 次の区間の平均点
    const nStart = Math.floor((i + 1) * every) + 1, nEnd = Math.min(Math.floor((i + 2) * every) + 1, data.length);
    let avgT = 0, avgV = 0;
    for (let j = nStart; j < nEnd; j++) { avgT += data[j]!.t; avgV += data[j]!.v; }
    avgT /= nEnd - nStart; avgV /= nEnd - nStart;
    // 今の区間で、直前に選んだ点・次の区間の平均点との三角形の面積が最大の点を選ぶ
    const start = Math.floor(i * every) + 1, end = Math.floor((i + 1) * every) + 1;
    let best = start, bestArea = -1;
    for (let j = start; j < end; j++) {
      const area = Math.abs((data[a]!.t - avgT) * (data[j]!.v - data[a]!.v) - (data[a]!.t - data[j]!.t) * (avgV - data[a]!.v));
      if (area > bestArea) { bestArea = area; best = j; }
    }
    out.push(data[best]!);
    a = best;
  }
  out.push(data.at(-1)!);
  return out;
}
