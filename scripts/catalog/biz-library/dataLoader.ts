/**
 * DataLoader（同じ瞬間に出た複数の取得を 1 回のまとめ取得にする）。GraphQL のリゾルバや、ループの中の ID 参照で起きる
 * N+1 問題を防ぐ。同じキーは 1 回だけ取り、結果はこのインスタンスの間キャッシュする。外部ライブラリ不要。
 */
export class DataLoader<K, V> {
  private queue: { key: K; resolve: (v: V) => void; reject: (e: unknown) => void }[] = [];
  private scheduled = false;
  private readonly cache = new Map<string, Promise<V>>();
  /**
   * batchFn: キーの配列を受け取り、同じ順序・同じ長さの結果（失敗は Error のインスタンス）を返す。
   * maxBatch: 1 回にまとめる最大件数。keyOf: キーの比較に使う文字列化（既定 JSON）
   */
  constructor(
    private readonly batchFn: (keys: K[]) => Promise<(V | Error)[]>,
    private readonly o: { maxBatch?: number; cache?: boolean; keyOf?: (k: K) => string } = {},
  ) {}
  load(key: K): Promise<V> {
    const id = (this.o.keyOf ?? ((k: K) => JSON.stringify(k)))(key);
    if (this.o.cache !== false) {
      const hit = this.cache.get(id);
      if (hit) return hit;
    }
    const p = new Promise<V>((resolve, reject) => {
      this.queue.push({ key, resolve, reject });
      if (!this.scheduled) {
        this.scheduled = true;
        queueMicrotask(() => void this.flush()); // 同じ呼び出しの連なりが終わってからまとめて実行
      }
    });
    if (this.o.cache !== false) this.cache.set(id, p);
    return p;
  }
  loadMany(keys: K[]): Promise<(V | Error)[]> {
    return Promise.all(keys.map((k) => this.load(k).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))))));
  }
  clear(key?: K): void {
    if (key === undefined) this.cache.clear();
    else this.cache.delete((this.o.keyOf ?? ((k: K) => JSON.stringify(k)))(key));
  }
  private async flush(): Promise<void> {
    const batch = this.queue;
    this.queue = [];
    this.scheduled = false;
    const size = this.o.maxBatch ?? Infinity;
    for (let i = 0; i < batch.length; i += size) {
      const part = batch.slice(i, i + size);
      try {
        const results = await this.batchFn(part.map((p) => p.key));
        if (results.length !== part.length) throw new Error(`batchFn の結果の件数が合いません（キー ${part.length} 件に対して ${results.length} 件）`);
        part.forEach((p, j) => {
          const r = results[j]!;
          if (r instanceof Error) {
            p.reject(r);
            this.dropFailed(p.key);
          } else p.resolve(r);
        });
      } catch (e) {
        for (const p of part) { p.reject(e); this.dropFailed(p.key); }
      }
    }
  }
  private dropFailed(key: K) {
    this.cache.delete((this.o.keyOf ?? ((k: K) => JSON.stringify(k)))(key)); // 失敗はキャッシュしない（次は再取得）
  }
}
