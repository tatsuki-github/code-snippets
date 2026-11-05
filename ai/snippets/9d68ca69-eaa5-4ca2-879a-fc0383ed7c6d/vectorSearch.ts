/** ベクトル検索の基本部品: コサイン類似度、Top-K、MMR（多様性を考慮した再ランク）、インメモリのベクトルストア。数万件程度まで。それ以上は pgvector 等を使う。 */
export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length) throw new RangeError(`dimension mismatch: ${a.length} vs ${b.length}`);
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}
export const norm = (a: ArrayLike<number>) => Math.sqrt(dot(a, a));
/** コサイン類似度（-1..1）。ゼロベクトルは 0。 */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const d = norm(a) * norm(b);
  return d === 0 ? 0 : dot(a, b) / d;
}
export function normalize(a: ArrayLike<number>): Float32Array {
  const n = norm(a);
  return Float32Array.from(a, (x) => (n === 0 ? 0 : x / n));
}

export type Hit<M> = { id: string; score: number; metadata: M };
export class VectorStore<M = Record<string, unknown>> {
  private items = new Map<string, { vec: Float32Array; metadata: M }>();
  private dim: number | null = null;

  /** 追加時に正規化して保存する（検索は内積だけで済む）。次元が混在するとエラー。 */
  upsert(id: string, vector: ArrayLike<number>, metadata: M): void {
    if (vector.length === 0) throw new RangeError('empty vector');
    if (this.dim !== null && vector.length !== this.dim) throw new RangeError(`dimension mismatch: expected ${this.dim}`);
    if (Array.from(vector).some((x) => !Number.isFinite(x))) throw new RangeError('vector contains non-finite values');
    this.dim = vector.length;
    this.items.set(id, { vec: normalize(vector), metadata });
  }
  delete(id: string): boolean {
    return this.items.delete(id);
  }
  get size() {
    return this.items.size;
  }
  /** score の降順で最大 k 件。minScore 未満は除外。filter でメタデータ絞り込み（テナント分離などに必ず使う）。 */
  search(query: ArrayLike<number>, k = 5, o: { minScore?: number; filter?: (m: M) => boolean } = {}): Hit<M>[] {
    const q = normalize(query);
    const hits: Hit<M>[] = [];
    for (const [id, it] of this.items) {
      if (o.filter && !o.filter(it.metadata)) continue;
      const score = dot(q, it.vec);
      if (score >= (o.minScore ?? -1)) hits.push({ id, score, metadata: it.metadata });
    }
    return hits.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, k);
  }
  /** MMR: 関連度と既選択との非類似度のバランスで k 件選ぶ（lambda=1 で通常検索、小さいほど多様）。 */
  searchMmr(query: ArrayLike<number>, k = 5, o: { lambda?: number; fetchK?: number; filter?: (m: M) => boolean } = {}): Hit<M>[] {
    const lambda = o.lambda ?? 0.5;
    const pool = this.search(query, o.fetchK ?? k * 4, { filter: o.filter });
    const selected: Hit<M>[] = [];
    while (selected.length < k && pool.length > 0) {
      let bestIdx = 0, best = -Infinity;
      pool.forEach((c, i) => {
        const redundancy = selected.length === 0 ? 0 : Math.max(...selected.map((s) => dot(this.items.get(c.id)!.vec, this.items.get(s.id)!.vec)));
        const mmr = lambda * c.score - (1 - lambda) * redundancy;
        if (mmr > best) (best = mmr), (bestIdx = i);
      });
      selected.push(pool.splice(bestIdx, 1)[0]!);
    }
    return selected;
  }
}
