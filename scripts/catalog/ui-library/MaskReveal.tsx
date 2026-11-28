/**
 * MaskReveal — カーソル位置の円形マスクから、下に隠れた別の内容がのぞく表示
 *
 * 設計参考: Aceternity UI SVG Mask Effect
 * - 表の内容の上に reveal（隠れた内容）を重ね、radial-gradient の mask-image で円の中だけ見せる（maskImageAt）
 * - 円の半径はホバーで revealSize へ、離れると 0 へ rAF でなめらかに近づける（再レンダーせず style を直接更新）
 * - 枠は tabIndex=0。フォーカス中は中央で開き、矢印キーで円を動かせる（Shift で大きく）、Esc で閉じる
 * - 円の縁は装飾なので aria-hidden。隠れた内容は visuallyHidden の要約（revealLabel）でも読める
 * - prefers-reduced-motion では半径を補間せず即座に切り替える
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

/** 位置 (x, y) を中心とする半径 r の円だけを見せるマスク */
export function maskImageAt(
  x: number,
  y: number,
  radius: number,
  feather = 0.15,
): string {
  const r = Math.max(0, radius);
  const inner = Math.max(0, r * (1 - feather));
  return `radial-gradient(circle at ${Math.round(x)}px ${Math.round(y)}px, #000 0px, #000 ${inner.toFixed(1)}px, transparent ${r.toFixed(1)}px)`;
}

/** 現在値を目標へ近づける（指数補間。差が小さければ目標にそろえる） */
export function approach(
  current: number,
  target: number,
  rate: number,
  frames: number,
): number {
  const next = target + (current - target) * Math.pow(1 - rate, frames);
  return Math.abs(next - target) < 0.5 ? target : next;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);
  return reduced;
}

export interface MaskRevealProps {
  /** 表に見えている内容 */
  children: ReactNode;
  /** 円の中から見える内容 */
  reveal: ReactNode;
  /** 読み上げ用の、隠れた内容の要約 */
  revealLabel?: string;
  /** 開いたときの半径（px） */
  revealSize?: number;
  /** 隠れた側の背景 */
  revealBackground?: string;
  "aria-label"?: string;
  className?: string;
}

export function MaskReveal({
  children,
  reveal,
  revealLabel,
  revealSize = 120,
  revealBackground = "#0f172a",
  "aria-label": ariaLabel,
  className = "",
}: MaskRevealProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const state = useRef({ x: 0, y: 0, r: 0, target: 0, raf: 0, last: 0 });
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;
  const hintId = useId();

  const paint = () => {
    const s = state.current;
    const mask = maskImageAt(s.x, s.y, s.r);
    const layer = layerRef.current;
    if (layer) {
      layer.style.setProperty("mask-image", mask);
      layer.style.setProperty("-webkit-mask-image", mask);
    }
    const ring = ringRef.current;
    if (ring) {
      ring.style.transform = `translate(${s.x - s.r}px, ${s.y - s.r}px)`;
      ring.style.width = ring.style.height = `${s.r * 2}px`;
      ring.style.opacity = s.r > 1 ? "1" : "0";
    }
  };

  const loop = (now: number) => {
    const s = state.current;
    s.raf = 0;
    const frames = s.last ? Math.min(4, (now - s.last) / 16.67) : 1;
    s.last = now;
    s.r = reducedRef.current ? s.target : approach(s.r, s.target, 0.2, frames);
    paint();
    if (s.r !== s.target) s.raf = requestAnimationFrame(loop);
    else s.last = 0;
  };

  const kick = () => {
    if (!state.current.raf) state.current.raf = requestAnimationFrame(loop);
  };

  useEffect(() => {
    const s = state.current;
    return () => cancelAnimationFrame(s.raf);
  }, []);

  const moveTo = (x: number, y: number, target: number) => {
    const s = state.current;
    s.x = x;
    s.y = y;
    s.target = target;
    paint();
    kick();
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    moveTo(e.clientX - r.left, e.clientY - r.top, revealSize);
    if (!open) setOpen(true);
  };

  const close = () => {
    state.current.target = 0;
    kick();
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 40 : 12;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[e.key];
    const el = rootRef.current;
    if (d && el) {
      e.preventDefault();
      const s = state.current;
      moveTo(
        Math.max(0, Math.min(el.clientWidth, s.x + d[0])),
        Math.max(0, Math.min(el.clientHeight, s.y + d[1])),
        revealSize,
      );
      setOpen(true);
    } else if (e.key === "Escape") {
      close();
    }
  };

  return (
    <div
      ref={rootRef}
      role="group"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-describedby={hintId}
      data-motion={reduced ? "reduced" : "full"}
      data-open={open || undefined}
      onPointerMove={onPointerMove}
      onPointerLeave={close}
      onFocus={(e) => {
        if (e.target !== e.currentTarget) return;
        moveTo(
          e.currentTarget.clientWidth / 2,
          e.currentTarget.clientHeight / 2,
          revealSize,
        );
        setOpen(true);
      }}
      onBlur={close}
      onKeyDown={onKeyDown}
      className={[
        "relative overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
        className,
      ].join(" ")}
    >
      {children}
      <div
        ref={layerRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: revealBackground,
          maskImage: maskImageAt(0, 0, 0),
          WebkitMaskImage: maskImageAt(0, 0, 0),
        }}
      >
        {reveal}
      </div>
      <div
        ref={ringRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 rounded-full border border-white/40"
        style={{ opacity: 0, width: 0, height: 0 }}
      />
      <span id={hintId} className="sr-only">
        {revealLabel ? `隠れた内容: ${revealLabel}。` : ""}
        カーソルを重ねるか矢印キーで、円の中に隠れた内容が見えます。
      </span>
    </div>
  );
}
