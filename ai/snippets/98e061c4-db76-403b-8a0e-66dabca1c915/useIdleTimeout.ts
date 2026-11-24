/**
 * useIdleTimeout — 操作が無い時間を数え、警告を出してから自動ログアウトする
 *
 * 設計参考: react-idle-timer, 金融・医療系の管理画面のセッションタイムアウト警告
 * - マウス・キー・タッチ・スクロールを操作とみなす。timeout の warning 前に状態が "warning" になり、残り秒数を返す
 * - 警告中は通常の操作で延長しない（誤って延長されないように）。stay() で明示的に延長する
 * - 他のタブでの操作も localStorage の時刻で共有し、どれかのタブが使われていればログアウトしない
 * - 判定は「最後の操作の時刻」との差で行う（スリープ復帰・タイマーの遅れでも正しく切れる）
 */

import { useCallback, useEffect, useRef, useState } from "react";

export type IdleState = "active" | "warning" | "timedOut";

/** 最後の操作からの経過で状態を決める（純粋関数） */
export function idleStateOf(lastActive: number, now: number, timeout: number, warning: number): { state: IdleState; remaining: number } {
  const left = timeout - (now - lastActive);
  if (left <= 0) return { state: "timedOut", remaining: 0 };
  if (left <= warning) return { state: "warning", remaining: Math.ceil(left / 1000) };
  return { state: "active", remaining: Math.ceil(left / 1000) };
}

interface Options {
  /** 無操作で切れるまでの時間（ms） */
  timeout: number;
  /** 切れる何 ms 前から警告するか */
  warning?: number;
  onTimeout: () => void;
  /** タブ間で共有する localStorage のキー（null で共有しない） */
  storageKey?: string | null;
  enabled?: boolean;
}

const EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "wheel", "scroll"] as const;

export function useIdleTimeout({ timeout, warning = 60_000, onTimeout, storageKey = "idle-timeout:last-active", enabled = true }: Options) {
  const [status, setStatus] = useState<{ state: IdleState; remaining: number }>({ state: "active", remaining: Math.ceil(timeout / 1000) });
  const last = useRef(0);
  const stateRef = useRef<IdleState>("active");
  const timeoutRef = useRef(onTimeout);
  timeoutRef.current = onTimeout;

  const readShared = () => {
    if (!storageKey) return 0;
    try {
      return Number(localStorage.getItem(storageKey)) || 0;
    } catch {
      return 0;
    }
  };

  const mark = useCallback(
    (at = Date.now()) => {
      last.current = at;
      if (!storageKey) return;
      try {
        localStorage.setItem(storageKey, String(at));
      } catch {
        // プライベートモードなどで保存できなくても、このタブだけで判定する
      }
    },
    [storageKey],
  );

  useEffect(() => {
    if (!enabled) return;
    mark();
    stateRef.current = "active";
    let lastWrite = 0;
    const onActivity = () => {
      if (stateRef.current !== "active") return; // 警告中・切断後は操作で延長しない
      const now = Date.now();
      last.current = now;
      if (now - lastWrite > 1000) {
        lastWrite = now;
        mark(now); // localStorage への書き込みは 1 秒に 1 回まで
      }
    };
    const check = () => {
      last.current = Math.max(last.current, readShared()); // 他のタブでの操作・延長も反映する
      const next = idleStateOf(last.current, Date.now(), timeout, warning);
      if (next.state === "timedOut" && stateRef.current !== "timedOut") timeoutRef.current();
      stateRef.current = next.state;
      setStatus((s) => (s.state === next.state && s.remaining === next.remaining ? s : next));
    };
    for (const e of EVENTS) window.addEventListener(e, onActivity, { passive: true });
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 1000);
    return () => {
      for (const e of EVENTS) window.removeEventListener(e, onActivity);
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, timeout, warning, mark]);

  /** 警告から作業を続ける（時刻をリセット） */
  const stay = useCallback(() => {
    mark();
    stateRef.current = "active";
    setStatus({ state: "active", remaining: Math.ceil(timeout / 1000) });
  }, [mark, timeout]);

  return { ...status, stay };
}
