/**
 * Tour — 画面の要素を順に照らして説明する操作ガイド（初回ログイン時の案内・新機能の紹介）
 *
 * 設計参考: Ant Design Tour, Chakra UI Tour, Shepherd.js
 * - 各ステップは target（CSS セレクター または 要素を返す関数）と説明。対象の周りだけ明るく残して周囲を暗くする
 * - 対象が画面外ならスクロールして見せる。リサイズ・スクロールに追従して位置を計算し直す
 * - 対象が見つからないステップは画面中央に説明だけ出す（条件で表示されない要素でも止まらない）
 * - 「次へ」「戻る」「スキップ」、←→ キーで移動、Esc で終了。説明パネルにフォーカスを移す
 * - 暗い背景はクリックを止める（ガイド中に裏の画面を誤操作しない）
 */

import { ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface TourStep {
  target?: string | (() => HTMLElement | null);
  title: ReactNode;
  content: ReactNode;
  placement?: "top" | "bottom";
}

interface TourProps {
  steps: TourStep[];
  open: boolean;
  onClose: (completed: boolean) => void;
  /** 対象の周りの余白（px） */
  padding?: number;
}

type Rect = { top: number; left: number; width: number; height: number };

function resolveTarget(t: TourStep["target"]): HTMLElement | null {
  if (!t || typeof document === "undefined") return null;
  return typeof t === "string" ? document.querySelector<HTMLElement>(t) : t();
}

/** 説明パネルの位置（対象の下に入らなければ上、横は画面内に収める） */
export function panelPosition(target: Rect | null, panel: { width: number; height: number }, viewport: { width: number; height: number }, prefer: "top" | "bottom" = "bottom", gap = 12) {
  if (!target) return { top: Math.max(8, (viewport.height - panel.height) / 2), left: Math.max(8, (viewport.width - panel.width) / 2) };
  const below = target.top + target.height + gap;
  const above = target.top - gap - panel.height;
  const fitsBelow = below + panel.height <= viewport.height;
  const fitsAbove = above >= 0;
  const top = prefer === "top" ? (fitsAbove || !fitsBelow ? above : below) : fitsBelow || !fitsAbove ? below : above;
  const left = Math.max(8, Math.min(target.left + target.width / 2 - panel.width / 2, viewport.width - panel.width - 8));
  return { top: Math.max(8, Math.min(top, viewport.height - panel.height - 8)), left };
}

export function Tour({ steps, open, onClose, padding = 6 }: TourProps) {
  const id = useId();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const measure = useCallback(() => {
    if (!open || !step) return;
    const el = resolveTarget(step.target);
    const r = el?.getBoundingClientRect();
    const next = r ? { top: r.top - padding, left: r.left - padding, width: r.width + padding * 2, height: r.height + padding * 2 } : null;
    setRect(next);
    const p = panelRef.current?.getBoundingClientRect();
    if (p) setPos(panelPosition(next, p, { width: window.innerWidth, height: window.innerHeight }, step.placement));
  }, [open, step, padding]);

  const measureRef = useRef(measure);
  measureRef.current = measure;

  // ステップが変わったときだけ対象を見える位置へスクロールし、説明へフォーカスを移す
  // （親の再描画で steps が作り直されても、スクロールやフォーカスを繰り返さない）
  useLayoutEffect(() => {
    if (!open) return;
    const el = resolveTarget(steps[index]?.target);
    el?.scrollIntoView?.({ block: "center", inline: "nearest" });
    measureRef.current();
    panelRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index]);

  useEffect(() => {
    if (!open) return;
    const onChange = () => measureRef.current();
    window.addEventListener("resize", onChange);
    window.addEventListener("scroll", onChange, true);
    return () => {
      window.removeEventListener("resize", onChange);
      window.removeEventListener("scroll", onChange, true);
    };
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") onClose(false);
    else if (e.key === "ArrowRight") last ? onClose(true) : setIndex(index + 1);
    else if (e.key === "ArrowLeft" && index > 0) setIndex(index - 1);
    else return;
    e.preventDefault();
  }

  if (!open || !step || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[70]" onKeyDown={onKeyDown}>
      {/* 対象の周りだけ明るく残す（巨大な box-shadow で周囲を暗くする） */}
      <div className="absolute inset-0" aria-hidden />
      <div
        aria-hidden
        className="pointer-events-none absolute rounded-lg transition-all duration-200 motion-reduce:transition-none"
        style={rect ? { top: rect.top, left: rect.left, width: rect.width, height: rect.height, boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.55)" } : { inset: 0, background: "rgba(15, 23, 42, 0.55)" }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-c`}
        tabIndex={-1}
        style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
        className="absolute w-80 max-w-[calc(100vw-1rem)] rounded-lg bg-white p-4 shadow-xl outline-none"
      >
        <p className="text-xs text-slate-500" aria-live="polite">
          {index + 1} / {steps.length}
        </p>
        <h2 id={`${id}-t`} className="mt-1 text-base font-semibold text-slate-900">
          {step.title}
        </h2>
        <div id={`${id}-c`} className="mt-1 text-sm text-slate-600">
          {step.content}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button type="button" onClick={() => onClose(false)} className="text-xs text-slate-500 hover:underline">
            スキップ
          </button>
          <div className="flex gap-2">
            {index > 0 && (
              <button type="button" onClick={() => setIndex(index - 1)} className="rounded border border-slate-300 px-3 py-1 text-sm text-slate-700 hover:bg-slate-50">
                戻る
              </button>
            )}
            <button type="button" onClick={() => (last ? onClose(true) : setIndex(index + 1))} className="rounded bg-blue-600 px-3 py-1 text-sm font-medium text-white hover:bg-blue-700">
              {last ? "完了" : "次へ"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
