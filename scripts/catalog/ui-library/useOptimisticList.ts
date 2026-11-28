/**
 * useOptimisticList — 一覧の「楽観的更新」（操作を先に画面へ反映し、サーバーが失敗したら元へ戻す）
 *
 * 用途: ToDo・お気に入り・いいね・並べ替え・削除。待たずに反応する画面にする
 * - run(更新関数, 実行関数): 更新を即座に反映 → 実行関数が成功すれば確定、失敗すれば反映前へ戻して error を返す
 * - 連続した操作は順に積み重なり、1 つが失敗したときは「その操作だけ」を取り消す（ほかの成功分は残す）
 * - 確定値の置き換え: 実行関数が新しい項目を返したら confirm で差し替えられる（仮 ID → 本物の ID）
 */
import { useCallback, useRef, useState } from "react";

type Op<T> = { id: number; apply: (items: T[]) => T[] };

export function useOptimisticList<T>(initial: T[]) {
  const [base, setBase] = useState<T[]>(initial); // サーバーで確定した状態
  const [ops, setOps] = useState<Op<T>[]>([]); // まだ確定していない操作
  const [error, setError] = useState<Error | null>(null);
  const seq = useRef(0);

  const items = ops.reduce((acc, op) => op.apply(acc), base);

  const run = useCallback(
    async <R,>(apply: (items: T[]) => T[], action: () => Promise<R>, confirm?: (result: R, items: T[]) => T[]): Promise<{ ok: true; result: R } | { ok: false; error: Error }> => {
      const id = ++seq.current;
      setError(null);
      setOps((o) => [...o, { id, apply }]);
      try {
        const result = await action();
        // 確定: この操作を base に取り込み、保留から外す
        setBase((b) => {
          const applied = apply(b);
          return confirm ? confirm(result, applied) : applied;
        });
        setOps((o) => o.filter((x) => x.id !== id));
        return { ok: true, result };
      } catch (e) {
        const err = e instanceof Error ? e : new Error(String(e));
        setOps((o) => o.filter((x) => x.id !== id)); // この操作だけ取り消す
        setError(err);
        return { ok: false, error: err };
      }
    },
    [],
  );

  /** サーバーから取り直した一覧で確定状態を置き換える（保留中の操作はその上に重ね直す） */
  const reset = useCallback((next: T[]) => setBase(next), []);

  return { items, pending: ops.length, error, run, reset };
}
