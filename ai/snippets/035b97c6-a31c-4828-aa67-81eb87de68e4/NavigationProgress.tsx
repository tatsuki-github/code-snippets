/**
 * NavigationProgress — 画面上端の細い読み込みバー（ページ遷移・データ取得中の表示）
 *
 * 設計参考: Mantine NavigationProgress / nprogress
 * - 命令的 API: createNavigationProgress() のストア（既定は navigationProgress）に start / increment / set / complete / reset
 * - React 状態でも使える: progress と active を渡すと、ストアを使わずその値をそのまま描く（制御モード）
 * - 開始後はトリクル（少しずつ自動で進む）。進むほど 1 回の伸びを小さくし、完了するまで 99% で止まる（trickleStep）
 * - complete で 100% にしてからフェードアウトし、自動で 0 に戻す。タイマーは描画中の部品が持ち、外れると必ず止める
 */

import { useEffect, useSyncExternalStore } from "react";

export interface NavigationProgressState {
  /** 0〜100 */
  value: number;
  /** 読み込み中か（トリクルする） */
  active: boolean;
}

export interface NavigationProgressStore {
  getState: () => NavigationProgressState;
  subscribe: (listener: () => void) => () => void;
  start: () => void;
  increment: (step?: number) => void;
  set: (value: number) => void;
  complete: () => void;
  reset: () => void;
}

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/** トリクル 1 回ぶんの伸び。序盤は大きく、終盤ほど小さく、99% 以上は進めない */
export function trickleStep(value: number): number {
  if (value >= 99) return 0;
  if (value < 20) return 10;
  if (value < 50) return 4;
  if (value < 80) return 2;
  return 0.5;
}

export function createNavigationProgress(): NavigationProgressStore {
  let state: NavigationProgressState = { value: 0, active: false };
  const listeners = new Set<() => void>();
  const update = (next: NavigationProgressState) => {
    if (next.value === state.value && next.active === state.active) return;
    state = next;
    listeners.forEach((l) => l());
  };
  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      update({ value: state.active ? state.value : 8, active: true });
    },
    increment(step) {
      const base = state.active ? state.value : Math.min(state.value, 99);
      const by = step ?? trickleStep(base);
      update({ value: clamp(base + by, 0, 99), active: true });
    },
    set(value) {
      const v = clamp(value, 0, 100);
      update({ value: v, active: v > 0 && v < 100 });
    },
    complete() {
      update({ value: 100, active: false });
    },
    reset() {
      update({ value: 0, active: false });
    },
  };
}

/** アプリ全体で 1 つの既定ストア（どこからでも navigationProgress.start() で呼べる） */
export const navigationProgress = createNavigationProgress();

export interface NavigationProgressProps {
  /** 使うストア（既定は navigationProgress） */
  store?: NavigationProgressStore;
  /** 制御モード: 値（0〜100） */
  progress?: number;
  /** 制御モード: 読み込み中か（false で消える） */
  active?: boolean;
  color?: string;
  /** バーの太さ（px） */
  size?: number;
  /** トリクルの間隔（ms）。0 で止める */
  trickleInterval?: number;
  /** 完了後に消えるまでの時間（ms） */
  fadeDuration?: number;
  /** false で画面固定ではなく親要素（relative）の上端に置く */
  fixed?: boolean;
  zIndex?: number;
  "aria-label"?: string;
}

export function NavigationProgress({
  store = navigationProgress,
  progress,
  active,
  color = "#2563eb",
  size = 3,
  trickleInterval = 400,
  fadeDuration = 400,
  fixed = true,
  zIndex = 1000,
  "aria-label": ariaLabel = "ページの読み込み",
}: NavigationProgressProps) {
  const stored = useSyncExternalStore(
    store.subscribe,
    store.getState,
    store.getState,
  );
  const controlled = progress !== undefined;
  const value = progress !== undefined ? clamp(progress, 0, 100) : stored.value;
  const isActive = controlled ? (active ?? value < 100) : stored.active;

  // トリクル
  useEffect(() => {
    if (controlled || !stored.active || trickleInterval <= 0) return;
    const t = setInterval(() => store.increment(), trickleInterval);
    return () => clearInterval(t);
  }, [controlled, stored.active, trickleInterval, store]);

  // 完了 → フェード → 0 に戻す
  useEffect(() => {
    if (controlled || stored.active || stored.value < 100) return;
    const t = setTimeout(() => store.reset(), fadeDuration + 200);
    return () => clearTimeout(t);
  }, [controlled, stored.active, stored.value, fadeDuration, store]);

  if (value <= 0 && !isActive) return null;
  const fading = !isActive;

  return (
    <div
      className={[
        fixed ? "fixed" : "absolute",
        "inset-x-0 top-0 pointer-events-none",
      ].join(" ")}
      style={{ height: size, zIndex }}
    >
      <div
        role="progressbar"
        aria-label={ariaLabel}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value)}
        data-state={fading ? "complete" : "loading"}
        className="relative h-full transition-[width,opacity] ease-out motion-reduce:transition-none"
        style={{
          width: `${value}%`,
          backgroundColor: color,
          opacity: fading ? 0 : 1,
          transitionDuration: `200ms, ${fadeDuration}ms`,
          // 100% まで伸び切るのを見せてから消す
          transitionDelay: fading ? "0ms, 200ms" : "0ms",
        }}
      >
        <span
          aria-hidden="true"
          className="absolute right-0 top-0 h-full w-24 opacity-70"
          style={{ boxShadow: `0 0 10px ${color}, 0 0 5px ${color}` }}
        />
      </div>
    </div>
  );
}
