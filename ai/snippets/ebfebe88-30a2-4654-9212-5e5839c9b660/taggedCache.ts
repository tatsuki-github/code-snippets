/**
 * タグ付きキャッシュ（有効期限・タグでまとめて無効化・同時リクエストの 1 本化・期限切れ直後の古い値の提供・2 段構成）。
 * 「商品が更新されたら、その商品に関するキャッシュだけ消す」「同じキーを 100 人が同時に取りに来ても、元の取得は 1 回」を実現する。外部ライブラリ不要。
 */
export interface L2<T> {
  get(key: string): Promise<{ value: T; expiresAt: number; tags: string[] } | undefined>;
  set(key: string, e: { value: T; expiresAt: number; tags: string[] }): Promise<void>;
  delete(key: string): Promise<void>;
}
type Entry<T> = { value: T; expiresAt: number; staleUntil: number; tags: string[] };

export class TaggedCache<T> {
  private readonly l1 = new Map<string, Entry<T>>();
  private readonly byTag = new Map<string, Set<string>>();
  private readonly inflight = new Map<string, Promise<T>>();
  private generation = new Map<string, number>(); // 取得中に無効化されたら、結果をキャッシュへ入れないための世代
  constructor(private readonly o: { maxEntries?: number; now?: () => number; l2?: L2<T> } = {}) {}
  private now() { return (this.o.now ?? Date.now)(); }

  /**
   * 取得。キャッシュにあれば返し、無ければ loader を 1 回だけ呼ぶ（同時の呼び出しは同じ結果を待つ）。
   * staleMs を指定すると、期限切れから staleMs の間は古い値をすぐ返し、裏で更新する。
   */
  async get(key: string, loader: () => Promise<T>, o: { ttlMs: number; tags?: string[]; staleMs?: number }): Promise<T> {
    const t = this.now();
    const hit = this.l1.get(key);
    if (hit && hit.expiresAt > t) return hit.value;
    if (hit && hit.staleUntil > t) {
      void this.load(key, loader, o).catch(() => {}); // 裏で更新（失敗しても古い値を返し続ける）
      return hit.value;
    }
    if (this.o.l2) {
      const e = await this.o.l2.get(key);
      if (e && e.expiresAt > t) { this.put(key, e.value, { ttlMs: e.expiresAt - t, tags: e.tags }); return e.value; }
    }
    return this.load(key, loader, o);
  }
  private load(key: string, loader: () => Promise<T>, o: { ttlMs: number; tags?: string[]; staleMs?: number }): Promise<T> {
    const running = this.inflight.get(key);
    if (running) return running;
    const gen = this.generation.get(key) ?? 0;
    const p = (async () => {
      try {
        const value = await loader();
        if ((this.generation.get(key) ?? 0) === gen) {
          this.put(key, value, o);
          await this.o.l2?.set(key, { value, expiresAt: this.now() + o.ttlMs, tags: o.tags ?? [] });
        } // 取得中に無効化されたら、古い結果はキャッシュしない（呼び出し元には返す）
        return value;
      } finally {
        this.inflight.delete(key);
      }
    })();
    this.inflight.set(key, p);
    return p;
  }
  private put(key: string, value: T, o: { ttlMs: number; tags?: string[]; staleMs?: number }) {
    this.delete(key, false);
    const t = this.now();
    const tags = o.tags ?? [];
    this.l1.set(key, { value, expiresAt: t + o.ttlMs, staleUntil: t + o.ttlMs + (o.staleMs ?? 0), tags });
    for (const tag of tags) (this.byTag.get(tag) ?? this.byTag.set(tag, new Set()).get(tag)!).add(key);
    const max = this.o.maxEntries ?? 10_000;
    while (this.l1.size > max) this.delete(this.l1.keys().next().value!, false); // 古い順に追い出す
  }
  private delete(key: string, bump: boolean) {
    const e = this.l1.get(key);
    if (e) for (const tag of e.tags) { this.byTag.get(tag)?.delete(key); if (!this.byTag.get(tag)?.size) this.byTag.delete(tag); }
    this.l1.delete(key);
    if (bump) this.generation.set(key, (this.generation.get(key) ?? 0) + 1);
  }
  /** キーを無効化（取得中のものも、その結果を保存させない） */
  async invalidate(key: string): Promise<void> {
    this.delete(key, true);
    await this.o.l2?.delete(key);
  }
  /** タグのキーをまとめて無効化。消したキーの数を返す */
  async invalidateTag(tag: string): Promise<number> {
    const keys = [...(this.byTag.get(tag) ?? [])];
    for (const k of keys) await this.invalidate(k);
    return keys.length;
  }
  get size() { return this.l1.size; }
}
