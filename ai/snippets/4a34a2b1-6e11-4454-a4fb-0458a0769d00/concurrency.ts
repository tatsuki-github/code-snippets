/** ベクトルストア検索時のファイル単位並列度（デフォルト） */
export const DEFAULT_VECTOR_SEARCH_FILE_CONCURRENCY = 8;
const MIN_VECTOR_SEARCH_FILE_CONCURRENCY = 1;
const MAX_VECTOR_SEARCH_FILE_CONCURRENCY = 32;

/**
 * 環境変数 VECTOR_SEARCH_FILE_CONCURRENCY（1〜32）で上書き。未設定・不正時はデフォルト。
 */
export function getVectorSearchFileConcurrency(): number {
  const raw = process.env.VECTOR_SEARCH_FILE_CONCURRENCY;
  if (raw === undefined || raw === '') {
    return DEFAULT_VECTOR_SEARCH_FILE_CONCURRENCY;
  }
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) {
    return DEFAULT_VECTOR_SEARCH_FILE_CONCURRENCY;
  }
  return Math.min(
    MAX_VECTOR_SEARCH_FILE_CONCURRENCY,
    Math.max(MIN_VECTOR_SEARCH_FILE_CONCURRENCY, n)
  );
}

/**
 * 入力順を保持したまま、同時実行数を上限に mapper を走らせる。
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) {
    return [];
  }
  const concurrency = Math.min(Math.max(1, limit), items.length);
  const results: R[] = new Array(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const i = nextIndex++;
      if (i >= items.length) {
        return;
      }
      results[i] = await mapper(items[i], i);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}
