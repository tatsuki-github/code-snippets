/**
 * ImageCompare — 2 枚の画像を重ね、つまみを動かして比べる（ビフォーアフター・修正前後・点検の経年比較）
 *
 * 設計参考: img-comparison-slider, 不動産・リフォーム事例のビフォーアフター表示
 * - つまみは role="slider"。ドラッグ（Pointer Events）、クリックした位置へ移動、←→（Shift で 10%）・Home / End で操作
 * - 上の画像は clip-path で切り抜く（画像を縮めないので歪まない）。2 枚は同じ縦横比を前提にする
 */

import { KeyboardEvent, PointerEvent, useRef, useState } from "react";

interface ImageCompareProps {
  before: { src: string; alt: string };
  after: { src: string; alt: string };
  labels?: [string, string];
  /** 初期位置（0〜100%） */
  initial?: number;
  /** 縦横比（例 "16 / 9"） */
  aspectRatio?: string;
  className?: string;
}

export const clampPercent = (n: number) => Math.min(100, Math.max(0, Math.round(n * 10) / 10));

export function ImageCompare({ before, after, labels = ["修正前", "修正後"], initial = 50, aspectRatio = "16 / 9", className = "" }: ImageCompareProps) {
  const [pos, setPos] = useState(clampPercent(initial));
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const fromPointer = (clientX: number) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setPos(clampPercent(((clientX - rect.left) / rect.width) * 100));
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    fromPointer(e.clientX);
  };

  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const next = { ArrowLeft: pos - step, ArrowDown: pos - step, ArrowRight: pos + step, ArrowUp: pos + step, Home: 0, End: 100, PageDown: pos - 10, PageUp: pos + 10 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setPos(clampPercent(next));
  };

  return (
    <div
      ref={boxRef}
      onPointerDown={onDown}
      onPointerMove={(e) => dragging.current && fromPointer(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerCancel={() => (dragging.current = false)}
      style={{ aspectRatio, touchAction: "pan-y" }}
      className={`relative select-none overflow-hidden rounded-lg bg-slate-100 ${className}`}
    >
      <img src={after.src} alt={after.alt} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
      <img src={before.src} alt={before.alt} draggable={false} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} className="absolute inset-0 h-full w-full object-cover" />
      <span className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{labels[0]}</span>
      <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">{labels[1]}</span>
      <div style={{ left: `${pos}%` }} className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white shadow">
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${labels[0]}と${labels[1]}の境目`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pos}
          aria-valuetext={`${labels[0]} ${Math.round(pos)}%`}
          onKeyDown={onKey}
          className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border-2 border-white bg-slate-900/70 text-xs text-white shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          ⇔
        </div>
      </div>
    </div>
  );
}
