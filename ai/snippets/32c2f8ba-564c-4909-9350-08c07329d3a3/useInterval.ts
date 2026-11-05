/**
 * useInterval — setInterval を React に安全に統合する Hook
 *
 * 用途:
 * - ポーリング（一定間隔でデータを再取得）
 * - カウントダウンタイマー
 * - スライドショーの自動再生
 * - リアルタイムダッシュボードの更新
 *
 * 設計:
 * - Dan Abramov の実装を参考に、callback を ref で保持して
 *   クロージャ問題（古い state を参照する問題）を回避
 * - delay に null を渡すとインターバルを一時停止できる
 */

import { useEffect, useRef, useState } from "react";

/**
 * setInterval を React で安全に使う Hook
 *
 * @param callback - 実行する関数（毎回最新の値を参照できる）
 * @param delay - インターバル間隔（ミリ秒）。null で一時停止
 *
 * @example
 * // 1秒ごとにカウントアップ
 * const [count, setCount] = useState(0);
 * useInterval(() => setCount(c => c + 1), 1000);
 *
 * @example
 * // ポーリング（isActive が false のとき停止）
 * useInterval(fetchLatestData, isActive ? 5000 : null);
 */
export function useInterval(callback: () => void, delay: number | null): void {
  const savedCallback = useRef<() => void>(callback);

  // 最新の callback を ref に保持（依存配列なしで毎レンダリング後に更新）
  useEffect(() => {
    savedCallback.current = callback;
  });

  useEffect(() => {
    if (delay === null) return; // null のときは何もしない（一時停止）

    const id = setInterval(() => savedCallback.current(), delay);
    return () => clearInterval(id);
  }, [delay]);
}

/**
 * カウントダウンタイマー（0になったら停止）
 *
 * @example
 * const { remaining, isRunning, start, stop, reset } = useCountdown(60);
 */
export function useCountdown(initialSeconds: number) {
  const [remaining, setRemaining] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);

  useInterval(
    () => setRemaining((prev: number) => Math.max(0, prev - 1)),
    isRunning ? 1000 : null,
  );

  // 0 秒になったら停止する（状態更新関数の中では副作用を起こさない）
  useEffect(() => {
    if (isRunning && remaining <= 0) setIsRunning(false);
  }, [isRunning, remaining]);

  return {
    remaining,
    isRunning,
    start: () => setIsRunning(true),
    stop:  () => setIsRunning(false),
    reset: () => { setIsRunning(false); setRemaining(initialSeconds); },
  };
}

// 使用例:
// // 5秒ごとにデータ再取得
// useInterval(() => refetch(), 5000);
//
// // 一時停止付きポーリング
// const [paused, setPaused] = useState(false);
// useInterval(fetchData, paused ? null : 3000);
