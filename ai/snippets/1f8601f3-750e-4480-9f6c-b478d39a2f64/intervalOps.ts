/**
 * 区間の演算（時間帯・日付の期間・番号の範囲・IP アドレスの範囲など、数値の [start, end) の集まり）
 *
 * - normalize: 並べ替えて、重なる・接する区間をまとめる
 * - union / intersect / subtract: 区間の集まりどうしの和・積・差（「営業時間 − 予約済み = 空き時間」など）
 * - gaps: 範囲の中で区間に覆われていない部分（「稼働していない時間」「欠番の範囲」）
 * - coverage: 何本の区間が重なっているかの変化点（同時接続数・同時に必要な人数・会議室の最大使用数）
 * - 区間は半開区間 [start, end)。end ≦ start の区間は空として捨てる。closed: true の関数は整数の閉区間 [a, b] を扱う
 */

export type Interval = [start: number, end: number];

/** 重なる・接する区間をまとめて、開始の昇順にする */
export function normalize(list: Interval[]): Interval[] {
  const xs = list.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a).map(([a, b]) => [a, b] as Interval).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out: Interval[] = [];
  for (const iv of xs) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else out.push(iv);
  }
  return out;
}

export const union = (a: Interval[], b: Interval[]) => normalize([...a, ...b]);

export function intersect(a: Interval[], b: Interval[]): Interval[] {
  const x = normalize(a);
  const y = normalize(b);
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length && j < y.length) {
    const s = Math.max(x[i]![0], y[j]![0]);
    const e = Math.min(x[i]![1], y[j]![1]);
    if (e > s) out.push([s, e]);
    if (x[i]![1] < y[j]![1]) i++;
    else j++;
  }
  return out;
}

/** a から b を取り除く */
export function subtract(a: Interval[], b: Interval[]): Interval[] {
  const out: Interval[] = [];
  const cut = normalize(b);
  for (const [s0, e0] of normalize(a)) {
    let s = s0;
    for (const [cs, ce] of cut) {
      if (ce <= s) continue;
      if (cs >= e0) break;
      if (cs > s) out.push([s, cs]);
      s = Math.max(s, ce);
      if (s >= e0) break;
    }
    if (s < e0) out.push([s, e0]);
  }
  return out;
}

/** range の中で list に覆われていない部分。minLength 未満の隙間は返さない */
export function gaps(list: Interval[], range: Interval, minLength = 0): Interval[] {
  return subtract([range], list).filter(([s, e]) => e - s >= minLength);
}

/** 区間の合計の長さ（重なりは 1 回だけ数える） */
export const totalLength = (list: Interval[]) => normalize(list).reduce((n, [s, e]) => n + (e - s), 0);

/** 重なりの本数の変化点 [{ at, count }]。最後は count 0 で終わる */
export function coverage(list: Interval[]): { at: number; count: number }[] {
  const deltas = new Map<number, number>();
  for (const [s, e] of list) {
    if (!(e > s)) continue;
    deltas.set(s, (deltas.get(s) ?? 0) + 1);
    deltas.set(e, (deltas.get(e) ?? 0) - 1);
  }
  let count = 0;
  const out: { at: number; count: number }[] = [];
  for (const at of [...deltas.keys()].sort((a, b) => a - b)) {
    const d = deltas.get(at)!;
    if (d === 0) continue; // 終わりと始まりが同じ時刻で打ち消し合う
    count += d;
    out.push({ at, count });
  }
  return out;
}

/** 最大の重なりの本数と、その本数になる区間 */
export function maxOverlap(list: Interval[]): { count: number; during: Interval[] } {
  const pts = coverage(list);
  const max = Math.max(0, ...pts.map((p) => p.count));
  const during: Interval[] = [];
  pts.forEach((p, i) => {
    if (max > 0 && p.count === max) during.push([p.at, pts[i + 1]!.at]);
  });
  return { count: max, during: normalize(during) };
}

/** 整数の閉区間 [a, b]（番号・ID の範囲）を半開区間にして計算し、閉区間で返す */
export function closed<T extends Interval[] | Interval[][]>(fn: (...args: T) => Interval[], ...args: T): Interval[] {
  const open = args.map((x) => (Array.isArray(x[0]) ? (x as Interval[]).map(([a, b]) => [a, b + 1] as Interval) : [(x as Interval)[0], (x as Interval)[1] + 1])) as T;
  return fn(...open).map(([a, b]) => [a, b - 1]);
}

/** IPv4 の範囲（"10.0.0.0/24" や "10.0.0.1-10.0.0.9"）を区間にする */
export function ipv4Range(spec: string): Interval {
  const toNum = (ip: string) => {
    const p = ip.trim().split('.');
    if (p.length !== 4 || p.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) throw new RangeError(`IPv4 アドレスではありません: ${ip}`);
    return p.reduce((n, x) => n * 256 + Number(x), 0);
  };
  if (spec.includes('/')) {
    const [ip, bits] = spec.split('/');
    const b = Number(bits);
    if (!Number.isInteger(b) || b < 0 || b > 32) throw new RangeError(`プレフィックス長が不正: ${spec}`);
    const size = 2 ** (32 - b);
    const start = Math.floor(toNum(ip!) / size) * size;
    return [start, start + size];
  }
  const [a, b] = spec.split('-');
  return [toNum(a!), toNum(b ?? a!) + 1];
}

export const ipv4FromNum = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
