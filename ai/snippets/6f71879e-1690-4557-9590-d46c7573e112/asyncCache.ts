/**
 * 非同期キャッシュ（single-flight・TTL・stale-while-revalidate・LRU 上限）: マスタ・設定・外部 API の結果を短時間だけ再利用する。
 *
 * - 同じキーの同時の取得は 1 回にまとめる（single-flight。キャッシュが切れた瞬間に DB・API へ同じ問い合わせが殺到しない）
 * - ttlMs の間は新鮮。staleMs の間は古い値をすぐ返しつつ、裏で 1 回だけ取り直す（stale-while-revalidate）
 * - 取得の失敗はキャッシュしない。裏の取り直しが失敗しても古い値を staleMs まで使い続ける（onError で通知）
 * - maxEntries を超えたら最も長く使われていないキーから捨てる（LRU）。invalidate / invalidatePrefix で明示的に消せる
 * - 世代番号で、invalidate 中に完了した古い取得の結果を書き戻さない
 */

export interface AsyncCacheOptions {
  ttlMs: number;
  /** ttl 経過後も古い値を返してよい追加時間（0 で無効） */
  staleMs?: number;
  maxEntries?: number;
  onError?: (key: string, error: unknown) => void;
  now?: () => number;
}

interface Entry<V> {
  value?: { v: V; at: number };
  inflight?: Promise<V>;
  gen: number;
}

export function createAsyncCache<V>({ ttlMs, staleMs = 0, maxEntries = 1000, onError, now = Date.now }: AsyncCacheOptions) {
  const map = new Map<string, Entry<V>>();
  let generation = 0;

  const touch = (key: string, e: Entry<V>) => {
    map.delete(key);
    map.set(key, e);
    while (map.size > maxEntries) {
      // 取得中のキーは捨てない（待っている呼び出しがある）
      const victim = [...map.entries()].find(([, x]) => !x.inflight);
      if (!victim) break;
      map.delete(victim[0]);
    }
  };

  const load = (key: string, e: Entry<V>, loader: (key: string) => Promise<V>): Promise<V> => {
    if (e.inflight) return e.inflight;
    const gen = e.gen;
    const p = Promise.resolve()
      .then(() => loader(key))
      .then(
        (v) => {
          if (map.get(key) === e && e.gen === gen) e.value = { v, at: now() };
          return v;
        },
        (err) => {
          throw err;
        },
      )
      .finally(() => {
        if (e.inflight === p) e.inflight = undefined;
        if (!e.value && map.get(key) === e && !e.inflight) map.delete(key); // 失敗して値も無いなら残さない
      });
    e.inflight = p;
    return p;
  };

  return {
    /** キャッシュがあれば返し、無ければ loader で取得する */
    async get(key: string, loader: (key: string) => Promise<V>): Promise<V> {
      let e = map.get(key);
      if (!e) {
        e = { gen: generation };
        map.set(key, e);
      }
      touch(key, e);
      const age = e.value ? now() - e.value.at : Infinity;
      if (e.value && age < ttlMs) return e.value.v;
      if (e.value && age < ttlMs + staleMs) {
        // 古い値をすぐ返し、裏で取り直す（失敗しても古い値は残す）
        load(key, e, loader).catch((err) => onError?.(key, err));
        return e.value.v;
      }
      return load(key, e, loader);
    },
    /** 値を直接入れる（更新 API の応答をそのまま使うときなど） */
    set(key: string, value: V) {
      const e = map.get(key) ?? { gen: generation };
      e.gen++;
      e.value = { v: value, at: now() };
      touch(key, e);
    },
    invalidate(key: string) {
      const e = map.get(key);
      if (e) e.gen++;
      map.delete(key);
    },
    invalidatePrefix(prefix: string) {
      for (const [k, e] of [...map]) if (k.startsWith(prefix)) {
        e.gen++;
        map.delete(k);
      }
    },
    clear() {
      generation++;
      for (const e of map.values()) e.gen++;
      map.clear();
    },
    size: () => map.size,
    peek: (key: string) => map.get(key)?.value?.v,
  };
}
