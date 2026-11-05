/**
 * 日本語対応の全文検索（文字 2-gram + BM25）。形態素解析器や埋め込み API なしで、社内マニュアル・FAQ 程度（数千〜数万件）の検索に使える。
 * 英数字は単語単位、日本語は連続する 2 文字の組で索引化するので、語の途中の一致（「返金」→「返金手続き」）も拾える。メモリ上の索引で、再起動時に作り直す。
 */
export type SearchHit<M> = { id: string; score: number; meta: M };

/** 全角半角・大文字小文字をそろえ、検索に使う語（英数字の単語 + 日本語などの 2-gram。1 文字だけの連なりは 1-gram）に分ける。 */
export function tokenize(text: string): string[] {
  const t = text.normalize('NFKC').toLowerCase();
  const out: string[] = [];
  for (const m of t.matchAll(/[a-z0-9_]+|[^\sa-z0-9_\p{P}\p{S}]+/gu)) {
    const run = m[0];
    if (/^[a-z0-9_]+$/.test(run)) {
      out.push(run);
      continue;
    }
    const chars = [...run];
    if (chars.length === 1) out.push(chars[0]!);
    else for (let i = 0; i < chars.length - 1; i++) out.push(chars[i]! + chars[i + 1]!);
  }
  return out;
}

export class TextIndex<M = unknown> {
  private docs = new Map<string, { len: number; tf: Map<string, number>; meta: M }>();
  private df = new Map<string, number>();
  private totalLen = 0;
  constructor(private readonly k1 = 1.2, private readonly b = 0.75) {}

  get size() {
    return this.docs.size;
  }
  /** 登録済みの id（索引を作り直すときに、消えた文書の id を探すのに使う）。 */
  ids(): string[] {
    return [...this.docs.keys()];
  }
  /** 同じ id を追加すると置き換える。 */
  add(id: string, text: string, meta: M): void {
    this.remove(id);
    const tokens = tokenize(text);
    const tf = new Map<string, number>();
    for (const tk of tokens) tf.set(tk, (tf.get(tk) ?? 0) + 1);
    for (const tk of tf.keys()) this.df.set(tk, (this.df.get(tk) ?? 0) + 1);
    this.docs.set(id, { len: tokens.length, tf, meta });
    this.totalLen += tokens.length;
  }
  remove(id: string): void {
    const d = this.docs.get(id);
    if (!d) return;
    for (const tk of d.tf.keys()) {
      const n = (this.df.get(tk) ?? 1) - 1;
      if (n <= 0) this.df.delete(tk);
      else this.df.set(tk, n);
    }
    this.totalLen -= d.len;
    this.docs.delete(id);
  }
  /** スコアの高い順。クエリの語がひとつも含まれない文書は返さない。minScore で弱い一致を除く。 */
  search(query: string, o: { limit?: number; minScore?: number; filter?: (meta: M) => boolean } = {}): SearchHit<M>[] {
    const terms = [...new Set(tokenize(query))];
    const n = this.docs.size;
    if (!terms.length || !n) return [];
    const avg = this.totalLen / n || 1;
    const hits: SearchHit<M>[] = [];
    for (const [id, d] of this.docs) {
      if (o.filter && !o.filter(d.meta)) continue;
      let score = 0;
      for (const tk of terms) {
        const f = d.tf.get(tk);
        if (!f) continue;
        const df = this.df.get(tk)!;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += (idf * f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / avg));
      }
      if (score > 0 && score >= (o.minScore ?? 0)) hits.push({ id, score, meta: d.meta });
    }
    return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, o.limit ?? 5);
  }
}
