/**
 * useDocumentVisibility — タブが表示中か（裏に回っていないか）を返し、戻ってきた瞬間に処理を走らせるフック
 *
 * 設計参考: Mantine useDocumentVisibility, react-use usePageLeave, TanStack Query の refetchOnWindowFocus
 * - visibilitychange を useSyncExternalStore で購読（SSR では "visible" 扱い）
 * - onVisible に渡した関数を「裏から戻ったとき」に呼ぶ（最新データの再取得・ポーリング再開）。
 *   minHiddenMs で「一定時間以上裏にいたときだけ」に絞れる（タブを一瞬切り替えただけでは取り直さない）
 * - hiddenSince で裏に回った時刻を返す（動画の一時停止・入力途中の自動保存の判断に使う）
 */

import { useEffect, useRef, useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
const snapshot = () => document.visibilityState;

/** 戻ったときに onVisible を呼ぶべきか */
export const shouldNotify = (hiddenAt: number | null, now: number, minHiddenMs: number) => hiddenAt !== null && now - hiddenAt >= minHiddenMs;

interface Options {
  onVisible?: (hiddenForMs: number) => void;
  onHidden?: () => void;
  minHiddenMs?: number;
}

export function useDocumentVisibility({ onVisible, onHidden, minHiddenMs = 0 }: Options = {}) {
  const state = useSyncExternalStore(subscribe, snapshot, () => "visible" as DocumentVisibilityState);
  const hiddenAt = useRef<number | null>(null);
  const handlers = useRef({ onVisible, onHidden });
  handlers.current = { onVisible, onHidden };

  useEffect(() => {
    if (state === "hidden") {
      hiddenAt.current = Date.now();
      handlers.current.onHidden?.();
    } else if (hiddenAt.current !== null) {
      const now = Date.now();
      if (shouldNotify(hiddenAt.current, now, minHiddenMs)) handlers.current.onVisible?.(now - hiddenAt.current);
      hiddenAt.current = null;
    }
  }, [state, minHiddenMs]);

  return { visible: state === "visible", state, hiddenSince: state === "hidden" ? hiddenAt.current : null };
}
