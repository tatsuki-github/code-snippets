import { useCallback, useEffect, useReducer, useRef, useState } from "react";

/** 軽量なデータ取得フック（キー単位のキャッシュ・同時リクエストの統合・stale 管理・再取得・無効化）。TanStack Query を入れるほどではない小規模用。 */
type Entry = { data?: unknown; error?: Error; updatedAt: number; promise?: Promise<void>; listeners: Set<() => void>; controller?: AbortController; generation: number };
const cache = new Map<string, Entry>();
const entryOf = (key: string): Entry => {
  let e = cache.get(key);
  if (!e) cache.set(key, (e = { updatedAt: 0, listeners: new Set(), generation: 0 }));
  return e;
};
const notify = (e: Entry) => e.listeners.forEach((l) => l());

function fetchInto<T>(key: string, fetcher: (signal: AbortSignal) => Promise<T>): Promise<void> {
  const e = entryOf(key);
  if (e.promise) return e.promise; // 同じキーの同時リクエストは 1 回にまとめる
  const controller = new AbortController();
  const gen = ++e.generation;
  e.controller = controller;
  const p = fetcher(controller.signal).then(
    (data) => { if (e.generation === gen) { e.data = data; e.error = undefined; e.updatedAt = Date.now(); } },
    (err) => { if (e.generation === gen && !controller.signal.aborted) e.error = err instanceof Error ? err : new Error(String(err)); },
  ).finally(() => { if (e.generation === gen) { e.promise = undefined; e.controller = undefined; } notify(e); });
  e.promise = p;
  notify(e);
  return p;
}

/** キーが一致（prefix 指定可）するキャッシュを無効化し、表示中のものは再取得させる。ログアウト時は clearQueryCache() を呼ぶ。 */
export function invalidateQueries(keyOrPrefix: string, { prefix = false } = {}): void {
  for (const [k, e] of cache) {
    if (k === keyOrPrefix || (prefix && k.startsWith(keyOrPrefix))) {
      e.updatedAt = 0;
      e.generation++; // 実行中の古い応答は捨てる
      e.promise = undefined;
      e.controller?.abort();
      notify(e);
    }
  }
}
export function clearQueryCache(): void {
  for (const e of cache.values()) { e.generation++; e.controller?.abort(); }
  cache.clear();
}

export type UseQueryOptions = { staleMs?: number; enabled?: boolean };
export function useQuery<T>(key: string, fetcher: (signal: AbortSignal) => Promise<T>, { staleMs = 30_000, enabled = true }: UseQueryOptions = {}) {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const entry = entryOf(key);

  useEffect(() => {
    const e = entryOf(key);
    e.listeners.add(rerender);
    return () => {
      e.listeners.delete(rerender);
      if (e.listeners.size === 0 && e.promise) { e.generation++; e.controller?.abort(); e.promise = undefined; } // 誰も見ていない取得は中止する
    };
  }, [key]);

  const staleMsRef = useRef(staleMs);
  staleMsRef.current = staleMs;
  // 取得するかどうかは「キー変更・有効化・無効化（generation の変化）」のタイミングでだけ判断する。
  // 取得完了のたびに再判定すると、staleMs が短いときに再取得が止まらなくなる。
  useEffect(() => {
    const e = entryOf(key);
    if (enabled && Date.now() - e.updatedAt > staleMsRef.current && !e.promise) void fetchInto(key, (s) => fetcherRef.current(s));
  }, [key, enabled, entry.generation]);

  const refetch = useCallback(() => fetchInto(key, (s) => fetcherRef.current(s)), [key]);
  return { data: entry.data as T | undefined, error: entry.error, isLoading: enabled && entry.data === undefined && !entry.error, isFetching: !!entry.promise, refetch };
}

/** 更新系（POST/PUT/DELETE）の実行状態を管理する。成功後に invalidateQueries で一覧を更新する。 */
export function useMutation<A, R>(fn: (arg: A) => Promise<R>, o: { onSuccess?: (result: R, arg: A) => void } = {}) {
  const [state, setState] = useState<{ isPending: boolean; error?: Error; data?: R }>({ isPending: false });
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const onSuccess = useRef(o.onSuccess);
  onSuccess.current = o.onSuccess;
  const mutate = useCallback(async (arg: A): Promise<R | undefined> => {
    setState({ isPending: true });
    let data: R;
    try {
      data = await fnRef.current(arg);
    } catch (e) {
      if (mounted.current) setState({ isPending: false, error: e instanceof Error ? e : new Error(String(e)) });
      return undefined;
    }
    if (mounted.current) setState({ isPending: false, data });
    onSuccess.current?.(data, arg); // 成功後のコールバックの例外を「更新の失敗」として扱わない
    return data;
  }, []);
  return { ...state, mutate };
}
