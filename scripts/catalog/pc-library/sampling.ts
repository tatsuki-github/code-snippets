/**
 * 標本の抽出（検品・監査・品質チェック・機械学習の検証データ）
 *
 * - reservoirSample: 件数の分からないストリームから、偏りなく k 件（Algorithm L。読み飛ばしで速い）
 * - weightedSample: 重み付きの非復元抽出 k 件（Efraimidis–Spirakis の A-ExpJ 相当。重み 0 は選ばない）
 * - stratifiedSample: 層（部署・地域・月など）ごとに、比例配分・均等配分・最小件数つきで抽出
 * - hashSample: ID のハッシュで決める「この ID は 5% に入るか」。何度実行しても、別のシステムでも同じ ID が選ばれる
 * - 乱数は seed を渡すと再現できる（監査で同じ標本を再抽出できるように）。暗号用途には使わない
 */

/** 再現できる疑似乱数（mulberry32） */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ストリームから一様に k 件（順序は読み込み順を保つ） */
export function reservoirSample<T>(items: Iterable<T>, k: number, random: () => number = Math.random): T[] {
  if (!Number.isInteger(k) || k < 0) throw new RangeError('k must be a non-negative integer');
  if (k === 0) return [];
  const res: { item: T; index: number }[] = [];
  const it = items[Symbol.iterator]();
  let index = 0;
  for (; index < k; index++) {
    const n = it.next();
    if (n.done) return res.map((r) => r.item);
    res.push({ item: n.value, index });
  }
  // Algorithm L（Li 1994）
  let w = Math.exp(Math.log(random() || Number.MIN_VALUE) / k);
  for (;;) {
    const skip = Math.floor(Math.log(random() || Number.MIN_VALUE) / Math.log(1 - w));
    let n: IteratorResult<T>;
    for (let s = 0; s < skip; s++) {
      n = it.next();
      if (n.done) return res.sort((a, b) => a.index - b.index).map((r) => r.item);
      index++;
    }
    n = it.next();
    if (n.done) return res.sort((a, b) => a.index - b.index).map((r) => r.item);
    res[Math.floor(random() * k)] = { item: n.value, index: index++ };
    w *= Math.exp(Math.log(random() || Number.MIN_VALUE) / k);
  }
}

/** 重み付きの非復元抽出（重みに比例して選ばれやすい） */
export function weightedSample<T>(items: Iterable<T>, k: number, weight: (item: T) => number, random: () => number = Math.random): T[] {
  const keyed: { item: T; key: number }[] = [];
  for (const item of items) {
    const w = weight(item);
    if (!(w > 0) || !Number.isFinite(w)) continue;
    keyed.push({ item, key: Math.log(random() || Number.MIN_VALUE) / w }); // u^(1/w) の対数（大きいほど選ばれる）
  }
  return keyed.sort((a, b) => b.key - a.key).slice(0, k).map((x) => x.item);
}

export interface StratifiedOptions {
  /** 合計の抽出件数 */
  total: number;
  /** proportional: 層の大きさに比例 / equal: 均等 */
  allocation?: 'proportional' | 'equal';
  /** どの層からも最低この件数（層の件数が少なければ全件） */
  minPerStratum?: number;
  random?: () => number;
}

/** 最大剰余法で、合計 total を層へ配分する（合計がずれない） */
export function allocate(sizes: Record<string, number>, { total, allocation = 'proportional', minPerStratum = 0 }: Omit<StratifiedOptions, 'random'>): Record<string, number> {
  const keys = Object.keys(sizes).sort();
  const out: Record<string, number> = Object.fromEntries(keys.map((k) => [k, Math.min(sizes[k]!, minPerStratum)]));
  let left = Math.min(total, keys.reduce((a, k) => a + sizes[k]!, 0)) - Object.values(out).reduce((a, b) => a + b, 0);
  while (left > 0) {
    const open = keys.filter((k) => out[k]! < sizes[k]!);
    if (!open.length) break;
    const weights = open.map((k) => (allocation === 'equal' ? 1 : sizes[k]! - out[k]!));
    const sum = weights.reduce((a, b) => a + b, 0);
    const raw = open.map((k, i) => ({ k, exact: (left * weights[i]!) / sum }));
    let given = 0;
    for (const r of raw) {
      const add = Math.min(Math.floor(r.exact), sizes[r.k]! - out[r.k]!);
      out[r.k]! += add;
      given += add;
    }
    let rest = left - given;
    // 端数の大きい順に 1 件ずつ（同じなら層の名前順）
    for (const r of raw.sort((a, b) => (b.exact % 1) - (a.exact % 1) || (a.k < b.k ? -1 : 1))) {
      if (rest <= 0) break;
      if (out[r.k]! < sizes[r.k]!) {
        out[r.k]!++;
        rest--;
      }
    }
    if (rest === left - given && given === 0) break; // 進まない（すべて満杯）
    left = rest;
  }
  return out;
}

export function stratifiedSample<T>(items: T[], stratum: (item: T) => string, opts: StratifiedOptions): { sample: T[]; allocation: Record<string, number>; population: Record<string, number> } {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = stratum(item);
    const g = groups.get(key);
    if (g) g.push(item);
    else groups.set(key, [item]);
  }
  const population = Object.fromEntries([...groups].map(([k, v]) => [k, v.length]));
  const plan = allocate(population, opts);
  const random = opts.random ?? Math.random;
  const sample = Object.keys(plan).sort().flatMap((k) => reservoirSample(groups.get(k)!, plan[k]!, random));
  return { sample, allocation: plan, population };
}

/** ID のハッシュ（FNV-1a）で、rate（0〜1）の割合に入るかを決める。salt を変えると別の標本になる */
export function hashSample(id: string, rate: number, salt = ''): boolean {
  if (rate <= 0) return false;
  if (rate >= 1) return true;
  let h = 0x811c9dc5;
  for (const ch of `${salt}\u0000${id}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h = (h ^ (h >>> 13)) >>> 0; // ^ の結果は符号付きになるので、符号なしに戻してから割合にする
  return h / 4294967296 < rate;
}
