/**
 * データセットの再現できる分割と層化抽出（学習／評価の分割・評価用の見本の選び方）。外部ライブラリ不要。乱数ではなく ID のハッシュで決めるので、
 * 同じ入力・同じ salt なら毎回同じ結果になり、データが増えても既存の振り分けは変わらない。
 * - hashSplit: 項目を比率（例 train 80% / test 20%）で分ける。group を指定すると、同じグループ（同じ顧客・同じ文書など）は必ず同じ側に入る（漏れ防止）
 * - stratifiedSample: 層（カテゴリ）ごとの比率を保ったまま n 件を選ぶ。端数は最大剰余法で配る
 */
export class DatasetError extends Error {}
const fail = (m: string): never => { throw new DatasetError(m); };

function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) { h ^= byte; h = Math.imul(h, 0x01000193) >>> 0; }
  // 最後に MurmurHash3 の仕上げ（fmix32）を通す。FNV-1a だけだと、似た文字列（c0, c1, …）の上位ビットが偏る
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
const unit = (text: string) => fnv1a(text) / 0x1_0000_0000;

export function hashSplit<T>(items: readonly T[], o: { id: (item: T) => string; ratios: Readonly<Record<string, number>>; salt?: string; group?: (item: T) => string }): Record<string, T[]> {
  const names = Object.keys(o.ratios);
  const total = names.reduce((s, n) => s + o.ratios[n]!, 0);
  if (!names.length || names.some((n) => !(o.ratios[n]! > 0)) || Math.abs(total - 1) > 1e-9) fail('比率は正の数で、合計が 1 になるようにしてください');
  const ids = new Set<string>();
  const out: Record<string, T[]> = Object.fromEntries(names.map((n) => [n, []]));
  for (const item of items) {
    const id = o.id(item);
    if (!id || ids.has(id)) fail(`ID が空か重複しています: ${id}`);
    ids.add(id);
    const u = unit(`${o.salt ?? ''}\n${o.group ? o.group(item) : id}`);
    let acc = 0;
    let chosen = names[names.length - 1]!;
    for (const n of names) { acc += o.ratios[n]!; if (u < acc) { chosen = n; break; } }
    out[chosen]!.push(item);
  }
  return out;
}

export function stratifiedSample<T>(items: readonly T[], o: { id: (item: T) => string; stratum: (item: T) => string; n: number; seed?: string; /** 各層から最低限選ぶ件数（既定 0）。 */ minPerStratum?: number }): T[] {
  if (!Number.isInteger(o.n) || o.n < 0 || o.n > items.length) fail('件数は 0 以上、全体の件数以下の整数で指定してください');
  const min = o.minPerStratum ?? 0;
  const strata = new Map<string, T[]>();
  const ids = new Set<string>();
  for (const item of items) {
    const id = o.id(item);
    if (!id || ids.has(id)) fail(`ID が空か重複しています: ${id}`);
    ids.add(id);
    const s = o.stratum(item);
    (strata.get(s) ?? strata.set(s, []).get(s)!).push(item);
  }
  const keys = [...strata.keys()].sort();
  if (!Number.isInteger(min) || min < 0 || min * keys.length > o.n) fail('最低件数 × 層の数が、選ぶ件数を超えています');
  const exact = keys.map((k) => (strata.get(k)!.length * o.n) / items.length);
  const counts = exact.map((x, i) => Math.min(strata.get(keys[i]!)!.length, Math.max(min, Math.floor(x))));
  let left = o.n - counts.reduce((a, b) => a + b, 0);
  const order = keys.map((_, i) => i).sort((a, b) => (exact[b]! - Math.floor(exact[b]!)) - (exact[a]! - Math.floor(exact[a]!)) || a - b);
  while (left > 0) {
    let moved = false;
    for (const i of order) {
      if (left > 0 && counts[i]! < strata.get(keys[i]!)!.length) { counts[i]!++; left--; moved = true; }
    }
    if (!moved) break;
  }
  while (left < 0) {
    for (const i of [...order].reverse()) if (left < 0 && counts[i]! > min) { counts[i]!--; left++; }
  }
  const chosen = new Set<string>();
  keys.forEach((k, i) => {
    const ranked = [...strata.get(k)!].sort((a, b) => unit(`${o.seed ?? ''}\n${o.id(a)}`) - unit(`${o.seed ?? ''}\n${o.id(b)}`) || (o.id(a) < o.id(b) ? -1 : 1));
    ranked.slice(0, counts[i]).forEach((x) => chosen.add(o.id(x)));
  });
  return items.filter((x) => chosen.has(o.id(x)));
}
