/**
 * useThrottle / useThrottledCallback — 値の更新・関数の呼び出しを「一定間隔に 1 回」に間引くフック
 *
 * 設計参考: Mantine useThrottledValue・useThrottledCallback, lodash throttle
 * - debounce（止まってから 1 回）と違い、操作中も interval ごとに反映する（スクロール位置・ドラッグ・リサイズ・入力中のプレビュー）
 * - 最初の 1 回はすぐ実行し（leading）、間隔内に来た最後の呼び出しも間隔の終わりに必ず実行する（trailing）
 * - コールバックは最新のものを呼ぶ（古い state を参照しない）。アンマウント時に保留中の実行を取り消す
 * - cancel() で保留中の実行を捨て、flush() ですぐ実行できる
 */

import { useEffect, useMemo, useRef, useState } from "react";

/** フレームワークに依存しない throttle（テスト・React 外でも使える） */
export function throttle<A extends unknown[]>(fn: (...args: A) => void, interval: number, now: () => number = Date.now) {
  let last = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: A | null = null;
  const invoke = (args: A) => {
    last = now();
    pending = null;
    fn(...args);
  };
  const throttled = (...args: A) => {
    const wait = interval - (now() - last);
    if (wait <= 0) {
      clearTimeout(timer);
      timer = undefined;
      invoke(args);
    } else {
      pending = args;
      if (timer === undefined)
        timer = setTimeout(() => {
          timer = undefined;
          if (pending) invoke(pending);
        }, wait);
    }
  };
  throttled.cancel = () => {
    clearTimeout(timer);
    timer = undefined;
    pending = null;
  };
  throttled.flush = () => {
    if (!pending) return;
    clearTimeout(timer);
    timer = undefined;
    invoke(pending);
  };
  return throttled;
}

export function useThrottledCallback<A extends unknown[]>(fn: (...args: A) => void, interval = 200) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const throttled = useMemo(() => throttle((...args: A) => fnRef.current(...args), interval), [interval]);
  useEffect(() => () => throttled.cancel(), [throttled]);
  return throttled;
}

export function useThrottle<T>(value: T, interval = 200): T {
  const [throttled, setThrottled] = useState(value);
  const update = useThrottledCallback((v: T) => setThrottled(() => v), interval);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    update(value);
  }, [value, update]);
  return throttled;
}

