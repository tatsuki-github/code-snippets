/**
 * ほぼ同じ文書の検出（RAG の取り込み・学習データ・評価データの重複除去）
 *
 * - shingles: 文字 n-gram（日本語でも分かち書き不要。空白・記号・全角半角の違いは正規化して無視）
 * - MinHash: 文書を numHashes 個の最小ハッシュ値で表し、一致率で Jaccard 類似度を推定する
 * - LSH（バンド分割）: bands × rows に分け、どこかのバンドが一致した組だけを候補にする（全組の比較を避ける）。
 *   しきい値 ≒ (1 / bands)^(1 / rows) 付近で候補になる確率が急に上がる
 * - 候補は正確な Jaccard 類似度で確かめ、union-find でまとまり（クラスタ）にして、各まとまりで残す 1 件を決める
 * - SimHash: 64 bit の指紋とハミング距離（短い文・更新の検出向け）
 */

const FNV_OFFSET = 0x811c9dc5;
function fnv1a(s: string, seed = 0): number {
  let h = (FNV_OFFSET ^ seed) >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // 拡散（下位 bit の偏りを減らす）
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  return h >>> 0;
}

export const normalizeText = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

/** 文字 n-gram の集合（短い文字列は全体を 1 つ） */
export function shingles(text: string, n = 5): Set<string> {
  const chars = [...normalizeText(text)];
  const out = new Set<string>();
  if (chars.length === 0) return out;
  if (chars.length <= n) {
    out.add(chars.join(''));
    return out;
  }
  for (let i = 0; i + n <= chars.length; i++) out.add(chars.slice(i, i + n).join(''));
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  let inter = 0;
  const [small, big] = a.size <= b.size ? [a, b] : [b, a];
  for (const x of small) if (big.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function minhash(set: Set<string>, numHashes = 128): Uint32Array {
  const sig = new Uint32Array(numHashes).fill(0xffffffff);
  const base = [...set].map((s) => [fnv1a(s, 0x9e3779b9), fnv1a(s, 0x85ebca6b) | 1] as const);
  for (let i = 0; i < numHashes; i++) {
    let min = 0xffffffff;
    for (const [a, b] of base) {
      const h = (a + Math.imul(i, b)) >>> 0; // ハッシュ関数の族（2 つのハッシュの線形結合）
      if (h < min) min = h;
    }
    sig[i] = min;
  }
  return sig;
}

export const estimatedJaccard = (a: Uint32Array, b: Uint32Array) => {
  let same = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) same++;
  return same / a.length;
};

export interface Doc {
  id: string;
  text: string;
}

export interface DedupOptions {
  threshold?: number;
  ngram?: number;
  bands?: number;
  rows?: number;
  /** まとまりの中で残す文書を選ぶ（既定は最も長い文書、同じなら id の小さい方） */
  keep?: (a: Doc, b: Doc) => number;
}

/** 近い文書のまとまりを見つけ、残す文書と除く文書を返す */
export function findNearDuplicates(docs: Doc[], opts: DedupOptions = {}) {
  const { threshold = 0.8, ngram = 5, bands = 32, rows = 4 } = opts;
  const keep = opts.keep ?? ((a: Doc, b: Doc) => b.text.length - a.text.length || (a.id < b.id ? -1 : 1));
  const sets = docs.map((d) => shingles(d.text, ngram));
  const sigs = sets.map((s) => minhash(s, bands * rows));
  // LSH: バンドごとのバケット
  const candidates = new Set<string>();
  for (let b = 0; b < bands; b++) {
    const buckets = new Map<string, number[]>();
    sigs.forEach((sig, i) => {
      if (sets[i]!.size === 0) return;
      const key = Array.from(sig.subarray(b * rows, (b + 1) * rows)).join(',');
      const list = buckets.get(key);
      if (list) list.push(i);
      else buckets.set(key, [i]);
    });
    for (const list of buckets.values()) for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) candidates.add(`${list[x]},${list[y]}`);
  }
  // 候補を正確に確かめ、union-find でまとめる
  const parent = docs.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const pairs: { a: string; b: string; similarity: number }[] = [];
  for (const c of candidates) {
    const [x, y] = c.split(',').map(Number) as [number, number];
    const sim = jaccard(sets[x]!, sets[y]!);
    if (sim >= threshold) {
      pairs.push({ a: docs[x]!.id, b: docs[y]!.id, similarity: Math.round(sim * 1000) / 1000 });
      parent[find(x)] = find(y);
    }
  }
  const groups = new Map<number, Doc[]>();
  docs.forEach((d, i) => {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(d);
    else groups.set(r, [d]);
  });
  const clusters = [...groups.values()].filter((g) => g.length > 1).map((g) => [...g].sort(keep));
  const removed = new Set(clusters.flatMap((g) => g.slice(1).map((d) => d.id)));
  return {
    keep: docs.filter((d) => !removed.has(d.id)).map((d) => d.id),
    removed: [...removed],
    clusters: clusters.map((g) => ({ kept: g[0]!.id, duplicates: g.slice(1).map((d) => d.id) })),
    pairs: pairs.sort((p, q) => q.similarity - p.similarity),
    candidatesChecked: candidates.size,
  };
}

/** SimHash（64 bit を 16 進 16 桁で返す） */
export function simhash(text: string, ngram = 3): string {
  const v = new Array<number>(64).fill(0);
  const grams = new Map<string, number>();
  const chars = [...normalizeText(text)];
  for (let i = 0; i + ngram <= Math.max(chars.length, ngram); i++) {
    const g = chars.slice(i, i + ngram).join('');
    if (g) grams.set(g, (grams.get(g) ?? 0) + 1);
  }
  for (const [g, w] of grams) {
    const hi = fnv1a(g, 1);
    const lo = fnv1a(g, 2);
    for (let b = 0; b < 32; b++) {
      v[b] += hi & (1 << b) ? w : -w;
      v[b + 32] += lo & (1 << b) ? w : -w;
    }
  }
  let hi = 0;
  let lo = 0;
  for (let b = 0; b < 32; b++) {
    if (v[b]! > 0) hi |= 1 << b;
    if (v[b + 32]! > 0) lo |= 1 << b;
  }
  return (hi >>> 0).toString(16).padStart(8, '0') + (lo >>> 0).toString(16).padStart(8, '0');
}

export function hammingDistance(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < 16; i += 8) {
    let x = (parseInt(a.slice(i, i + 8), 16) ^ parseInt(b.slice(i, i + 8), 16)) >>> 0;
    while (x) {
      x &= x - 1;
      d++;
    }
  }
  return d;
}
