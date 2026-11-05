/**
 * useAsync — 非同期関数の実行状態（loading / data / error）を管理するフック
 *
 * 設計参考: TanStack Query の最小限版（キャッシュなし）
 * - 依存配列が変わると自動再実行。古いリクエストの結果は無視し、AbortSignal を渡して中断
 * - reload() で手動再実行。アンマウント後は state を更新しない
 */

import { DependencyList, useCallback, useEffect, useRef, useState } from "react";

export interface AsyncState<T> {
  data?: T;
  error?: Error;
  loading: boolean;
  reload: () => void;
}

export function useAsync<T>(fn: (signal: AbortSignal) => Promise<T>, deps: DependencyList = []): AsyncState<T> {
  const [state, setState] = useState<{ data?: T; error?: Error; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    const controller = new AbortController();
    setState((s) => ({ data: s.data, loading: true }));
    fnRef
      .current(controller.signal)
      .then((data) => !controller.signal.aborted && setState({ data, loading: false }))
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setState({ error: e instanceof Error ? e : new Error(String(e)), loading: false });
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}
