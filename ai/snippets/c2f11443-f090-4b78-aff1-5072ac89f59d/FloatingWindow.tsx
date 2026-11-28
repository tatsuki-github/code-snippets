/**
 * FloatingWindow — タイトルバーをドラッグして動かせる浮動ウィンドウ（メモ・プレビュー・補助パネル）
 *
 * 設計参考: Mantine FloatingWindow
 * - タイトルバーを Pointer Events でドラッグ（setPointerCapture でウィンドウ外へ出ても追従）。画面内に収める（clampPosition）
 * - キーボードでも動かせる: タイトルバー左の移動ボタンにフォーカスして矢印キー（Shift で 50px 刻み）
 * - 最小化（本文を畳む・aria-expanded）、閉じるボタン、ウィンドウ内にフォーカスがある状態の Esc で閉じる
 * - role="dialog"（非モーダル）で aria-labelledby にタイトルを結ぶ。既定で document.body へ portal する（SSR では描かない）
 */

import {
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

export interface Point {
  x: number;
  y: number;
}

/** 位置を画面（viewport）の内側に収める。ウィンドウの方が大きいときは左上を優先する */
export function clampPosition(
  pos: Point,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
): Point {
  const maxX = Math.max(margin, viewport.width - size.width - margin);
  const maxY = Math.max(margin, viewport.height - size.height - margin);
  return {
    x: Math.round(Math.min(maxX, Math.max(margin, pos.x))),
    y: Math.round(Math.min(maxY, Math.max(margin, pos.y))),
  };
}

/** 矢印キーでの移動量 */
export function keyboardOffset(key: string, shift: boolean): Point | null {
  const step = shift ? 50 : 10;
  if (key === "ArrowLeft") return { x: -step, y: 0 };
  if (key === "ArrowRight") return { x: step, y: 0 };
  if (key === "ArrowUp") return { x: 0, y: -step };
  if (key === "ArrowDown") return { x: 0, y: step };
  return null;
}

export interface FloatingWindowProps {
  opened: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  /** 初期位置（px、画面左上から） */
  initialPosition?: Point;
  width?: number;
  minimizable?: boolean;
  closeOnEscape?: boolean;
  /** 画面内に収める */
  constrainToViewport?: boolean;
  withinPortal?: boolean;
  onPositionChange?: (pos: Point) => void;
  zIndex?: number;
  className?: string;
}

export function FloatingWindow({
  opened,
  onClose,
  title,
  children,
  initialPosition = { x: 40, y: 80 },
  width = 320,
  minimizable = true,
  closeOnEscape = true,
  constrainToViewport = true,
  withinPortal = true,
  onPositionChange,
  zIndex = 300,
  className = "",
}: FloatingWindowProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const bodyId = `${id}-body`;
  const [mounted, setMounted] = useState(false);
  const [pos, setPos] = useState<Point>(initialPosition);
  const [minimized, setMinimized] = useState(false);
  const [dragging, setDragging] = useState(false);
  const winRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; dx: number; dy: number } | null>(
    null,
  );
  const posRef = useRef(pos);
  posRef.current = pos;
  const onPosRef = useRef(onPositionChange);
  onPosRef.current = onPositionChange;

  useEffect(() => setMounted(true), []);

  const place = (next: Point) => {
    const el = winRef.current;
    const clamped =
      constrainToViewport && el && typeof window !== "undefined"
        ? clampPosition(
            next,
            { width: el.offsetWidth, height: el.offsetHeight },
            { width: window.innerWidth, height: window.innerHeight },
          )
        : next;
    setPos(clamped);
    onPosRef.current?.(clamped);
  };

  // 開いたらウィンドウにフォーカスし、画面サイズが変わったら内側へ戻す
  useEffect(() => {
    if (!opened || !mounted) return;
    winRef.current?.focus();
    if (!constrainToViewport) return;
    const onResize = () => place(posRef.current);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // place は毎回作り直されるが、位置は ref 経由で最新を読む
  }, [opened, mounted, constrainToViewport]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("[data-fw-action]")) return; // 最小化・閉じるボタンは除く
    drag.current = {
      pointerId: e.pointerId,
      dx: e.clientX - pos.x,
      dy: e.clientY - pos.y,
    };
    const el = e.currentTarget;
    if (typeof el.setPointerCapture === "function") {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        /* 古い環境では捕捉しない */
      }
    }
    setDragging(true);
    e.preventDefault();
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    place({ x: e.clientX - d.dx, y: e.clientY - d.dy });
  }

  function endDrag(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    const el = e.currentTarget;
    if (
      typeof el.hasPointerCapture === "function" &&
      el.hasPointerCapture(e.pointerId)
    ) {
      el.releasePointerCapture(e.pointerId);
    }
  }

  function onTitleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const off = keyboardOffset(e.key, e.shiftKey);
    if (!off) return;
    e.preventDefault();
    place({ x: pos.x + off.x, y: pos.y + off.y });
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape" && closeOnEscape) {
      e.stopPropagation();
      onClose();
    }
  }

  if (!opened || !mounted) return null;

  const win = (
    <div
      ref={winRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className={[
        "fixed flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none",
        className,
      ].join(" ")}
      style={{ left: pos.x, top: pos.y, width, zIndex }}
    >
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        data-dragging={dragging || undefined}
        className={[
          "flex touch-none select-none items-center gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1.5",
          dragging ? "cursor-grabbing" : "cursor-grab",
        ].join(" ")}
      >
        <button
          type="button"
          aria-label="ウィンドウを移動（矢印キー）"
          onKeyDown={onTitleKeyDown}
          className="flex size-6 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span aria-hidden="true">⠿</span>
        </button>
        <h2
          id={titleId}
          className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800"
        >
          {title}
        </h2>
        {minimizable && (
          <button
            type="button"
            data-fw-action=""
            aria-label={minimized ? "元に戻す" : "最小化"}
            aria-expanded={!minimized}
            aria-controls={bodyId}
            onClick={() => setMinimized((m) => !m)}
            className="flex size-6 items-center justify-center rounded text-slate-500 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span aria-hidden="true">{minimized ? "▢" : "—"}</span>
          </button>
        )}
        <button
          type="button"
          data-fw-action=""
          aria-label="閉じる"
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded text-slate-500 hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      <div
        id={bodyId}
        hidden={minimized}
        className="max-h-[60vh] overflow-auto p-3 text-sm text-slate-700"
      >
        {children}
      </div>
    </div>
  );

  return withinPortal ? createPortal(win, document.body) : win;
}
