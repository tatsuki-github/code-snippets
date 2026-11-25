/**
 * PullToRefresh — 一覧の先頭で下へ引っ張って離すと再読み込みする（スマホのタイムライン・受信箱）
 *
 * 設計参考: Vuetify v-pull-to-refresh, Ant Design Mobile PullToRefresh
 * - スクロールが一番上のときだけ反応する。引いた量に抵抗をかけ（指の半分ほどしか動かない）、
 *   threshold を超えて離すと onRefresh を実行。Promise が終わるまでスピナーを出し、二重実行しない
 * - タッチ操作だけで反応する（マウスのドラッグや文字選択を邪魔しない）。横スワイプ（カルーセル）とも区別する
 * - タッチできない利用者のために、キーボードでフォーカスすると現れる「再読み込み」ボタンを置く
 * - 状態（引いて更新 / 離して更新 / 更新中）は aria-live で読み上げる
 */

import { ReactNode, TouchEvent, useEffect, useRef, useState } from "react";

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: ReactNode;
  threshold?: number;
  /** 引ける最大量（px） */
  max?: number;
  disabled?: boolean;
  /** スクロールする要素（既定はページ全体） */
  getScrollTop?: () => number;
}

/** 指の移動量に抵抗をかけた表示上の距離 */
export const pullDistance = (dy: number, max: number) => (dy <= 0 ? 0 : Math.min(max, dy * 0.5));

export type PullState = "idle" | "pulling" | "ready" | "refreshing";

export function PullToRefresh({ onRefresh, children, threshold = 64, max = 120, disabled = false, getScrollTop }: PullToRefreshProps) {
  const [distance, setDistance] = useState(0);
  const [state, setState] = useState<PullState>("idle");
  const start = useRef<{ x: number; y: number; vertical: boolean | null } | null>(null);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );

  const scrollTop = () => (getScrollTop ? getScrollTop() : typeof window !== "undefined" ? window.scrollY : 0);

  async function run() {
    if (state === "refreshing") return;
    setState("refreshing");
    setDistance(threshold);
    try {
      await onRefresh();
    } finally {
      if (mounted.current) {
        setState("idle");
        setDistance(0);
      }
    }
  }

  function onTouchStart(e: TouchEvent) {
    if (disabled || state === "refreshing" || scrollTop() > 0) return;
    const t = e.touches[0];
    start.current = { x: t.clientX, y: t.clientY, vertical: null };
  }
  function onTouchMove(e: TouchEvent) {
    const s = start.current;
    if (!s) return;
    const t = e.touches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (s.vertical === null && Math.abs(dx) + Math.abs(dy) > 8) s.vertical = Math.abs(dy) > Math.abs(dx);
    if (!s.vertical) return;
    const d = pullDistance(dy, max);
    setDistance(d);
    setState(d === 0 ? "idle" : d >= threshold ? "ready" : "pulling");
  }
  function onTouchEnd() {
    if (!start.current) return;
    start.current = null;
    if (state === "ready") void run();
    else {
      setState("idle");
      setDistance(0);
    }
  }

  const message = { idle: "", pulling: "引いて更新", ready: "離して更新", refreshing: "更新中…" }[state];
  const progress = Math.min(1, distance / threshold);

  return (
    <div onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd} className="relative">
      <button
        type="button"
        onClick={() => void run()}
        disabled={disabled || state === "refreshing"}
        className="sr-only z-10 rounded bg-white px-3 py-1 text-sm shadow focus:not-sr-only focus:absolute focus:left-1/2 focus:top-2 focus:-translate-x-1/2"
      >
        再読み込み
      </button>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 flex justify-center overflow-hidden" style={{ height: distance }}>
        <span className="mt-auto mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow" style={{ opacity: progress }}>
          <span
            className={["block h-5 w-5 rounded-full border-2 border-slate-300 border-t-blue-600", state === "refreshing" ? "animate-spin" : ""].join(" ")}
            style={state === "refreshing" ? undefined : { transform: `rotate(${progress * 270}deg)` }}
          />
        </span>
      </div>
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
      <div style={{ transform: `translateY(${distance}px)`, transition: start.current ? "none" : "transform 200ms ease-out" }}>{children}</div>
    </div>
  );
}
