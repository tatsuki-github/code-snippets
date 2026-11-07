/** LLM 呼び出しの結果キャッシュ: リクエストの正規化ハッシュ、TTL、同一リクエストの同時実行の統合（in-flight dedupe）、件数上限。温度 0 の分類・抽出・FAQ 等に有効。 */
async function sha256Hex(text: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** キー順を揃えた JSON（同じ内容なら同じ文字列）。undefined は除外。 */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  const withJson = v as { toJSON?: () => unknown };
  if (typeof withJson.toJSON === 'function') return canonicalJson(withJson.toJSON()); // Date など（キーを持たないため全部 {} になるのを防ぐ）
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}
export const requestKey = (request: unknown) => sha256Hex(canonicalJson(request));

export function createLlmCache<T>(o: { ttlMs?: number; maxEntries?: number; now?: () => number } = {}) {
  const ttl = o.ttlMs ?? 60 * 60 * 1000;
  const max = o.maxEntries ?? 1000;
  const now = o.now ?? Date.now;
  const done = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, Promise<T>>();
  return {
    /** キャッシュにあれば返し、無ければ fn を 1 回だけ実行する。失敗はキャッシュしない。tenant を含めたキーにして、他テナントの回答を返さないこと。 */
    async getOrCompute(request: unknown, fn: () => Promise<T>): Promise<{ value: T; cached: boolean }> {
      const key = await requestKey(request);
      const hit = done.get(key);
      if (hit && hit.expiresAt > now()) {
        done.delete(key);
        done.set(key, hit); // LRU: 最近使ったものを末尾へ
        return { value: hit.value, cached: true };
      }
      const pending = inflight.get(key);
      if (pending) return { value: await pending, cached: true };
      const p = fn();
      inflight.set(key, p);
      try {
        const value = await p;
        done.set(key, { value, expiresAt: now() + ttl });
        while (done.size > max) done.delete(done.keys().next().value as string);
        return { value, cached: false };
      } finally {
        inflight.delete(key);
      }
    },
    clear: () => done.clear(),
    size: () => done.size,
  };
}
