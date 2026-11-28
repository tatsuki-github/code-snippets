/**
 * CustomCursor — カーソルを独自の形に置き換える・ばねで遅れて付いてくる・名前ラベル付きの矢印が付いてくる
 *
 * 設計参考: Magic UI Pointer, Magic UI Smooth Cursor, Aceternity Following Pointer
 * - Pointer: 領域の中だけ通常カーソルを消し、渡した要素（既定は丸）をカーソル位置に表示する
 * - SmoothCursor: 目標位置へばね（springStep: 半陰的オイラー法）で追従し、動く向きに少し傾く。global でページ全体
 * - FollowingPointer: 領域に入ると、名前ラベル付きの矢印がばねで付いてくる（共同編集のカーソル風）
 * - 細かいポインター（pointer: fine）かつ reduced-motion でないときだけ有効。タッチ端末では通常カーソルのまま
 * - 追従する要素は aria-hidden・pointer-events: none。位置は rAF で style を直接書き換える（再描画しない）
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export interface SpringState {
  x: number;
  v: number;
}
export interface SpringConfig {
  stiffness?: number;
  damping?: number;
  mass?: number;
}

/** 1 次元のばねを dt 秒進める */
export function springStep(
  s: SpringState,
  target: number,
  dt: number,
  { stiffness = 320, damping = 28, mass = 1 }: SpringConfig = {},
): SpringState {
  const a = (stiffness * (target - s.x) - damping * s.v) / mass;
  const v = s.v + a * dt;
  return { x: s.x + v * dt, v };
}

/** 細かいポインターで、動きを減らす設定でないときだけ true */
function useCursorEnabled() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const fine = window.matchMedia("(pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setEnabled(!!fine.matches && !reduce.matches);
    update();
    fine.addEventListener?.("change", update);
    reduce.addEventListener?.("change", update);
    return () => {
      fine.removeEventListener?.("change", update);
      reduce.removeEventListener?.("change", update);
    };
  }, []);
  return enabled;
}

interface PointerProps {
  children: ReactNode;
  /** カーソルの代わりに出す要素 */
  cursor?: ReactNode;
  className?: string;
}

export function Pointer({ children, cursor, className = "" }: PointerProps) {
  const enabled = useCursorEnabled();
  const areaRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const [inside, setInside] = useState(false);

  return (
    <div
      ref={areaRef}
      data-custom-cursor={enabled || undefined}
      className={["relative", className].join(" ")}
      style={enabled ? { cursor: "none" } : undefined}
      onPointerMove={(e) => {
        if (!enabled || e.pointerType !== "mouse") return;
        const r = areaRef.current?.getBoundingClientRect();
        if (r && dotRef.current)
          dotRef.current.style.transform = `translate(${e.clientX - r.left}px, ${e.clientY - r.top}px)`;
        if (!inside) setInside(true);
      }}
      onPointerLeave={() => setInside(false)}
    >
      {children}
      {enabled && (
        <div
          ref={dotRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-50"
          style={{ opacity: inside ? 1 : 0, transition: "opacity 120ms" }}
        >
          <div className="-translate-x-1/2 -translate-y-1/2">
            {cursor ?? (
              <span className="block h-5 w-5 rounded-full border-2 border-white bg-sky-500/80 shadow-lg" />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** 位置をばねで追いかける rAF ループ */
function useSpringFollower(
  enabled: boolean,
  el: { current: HTMLElement | null },
  target: { current: { x: number; y: number } | null },
  config: SpringConfig,
  tiltWithVelocity: boolean,
) {
  useEffect(() => {
    if (!enabled) return;
    let raf = 0;
    let last = 0;
    let sx: SpringState = { x: 0, v: 0 };
    let sy: SpringState = { x: 0, v: 0 };
    let started = false;
    const loop = (now: number) => {
      const dt = last ? Math.min(0.032, (now - last) / 1000) : 0.016;
      last = now;
      const t = target.current;
      if (t) {
        if (!started) {
          sx = { x: t.x, v: 0 };
          sy = { x: t.y, v: 0 };
          started = true;
        }
        sx = springStep(sx, t.x, dt, config);
        sy = springStep(sy, t.y, dt, config);
        const node = el.current;
        if (node) {
          const speed = Math.hypot(sx.v, sy.v);
          const angle =
            tiltWithVelocity && speed > 40
              ? Math.max(-25, Math.min(25, sx.v / 40))
              : 0;
          node.style.transform = `translate(${sx.x}px, ${sy.x}px) rotate(${angle}deg)`;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // config はオブジェクトなので数値で比較する
  }, [
    enabled,
    el,
    target,
    config.stiffness,
    config.damping,
    config.mass,
    tiltWithVelocity,
  ]); // eslint-disable-line react-hooks/exhaustive-deps
}

interface SmoothCursorProps extends SpringConfig {
  children?: ReactNode;
  /** true でページ全体のカーソルを置き換える */
  global?: boolean;
  cursor?: ReactNode;
  className?: string;
}

const Arrow = ({ color = "#0f172a" }: { color?: string }) => (
  <svg width="22" height="24" viewBox="0 0 22 24" fill="none">
    <path
      d="M2 2l17 8-7.5 2.5L8 20z"
      fill={color}
      stroke="#fff"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
  </svg>
);

export function SmoothCursor({
  children,
  global = false,
  cursor,
  className = "",
  stiffness = 380,
  damping = 30,
  mass = 1,
}: SmoothCursorProps) {
  const enabled = useCursorEnabled();
  const areaRef = useRef<HTMLDivElement>(null);
  const curRef = useRef<HTMLDivElement>(null);
  const target = useRef<{ x: number; y: number } | null>(null);
  const [inside, setInside] = useState(false);
  useSpringFollower(
    enabled,
    curRef,
    target,
    { stiffness, damping, mass },
    true,
  );

  useEffect(() => {
    if (!enabled || !global) return;
    const root = document.documentElement;
    const prev = root.style.cursor;
    root.style.cursor = "none";
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      target.current = { x: e.clientX, y: e.clientY };
      setInside(true);
    };
    const onLeave = () => setInside(false);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      root.style.cursor = prev;
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [enabled, global]);

  const cursorEl = enabled && (
    <div
      ref={curRef}
      aria-hidden="true"
      className={[
        global ? "fixed" : "absolute",
        "pointer-events-none left-0 top-0 z-[60]",
      ].join(" ")}
      style={{ opacity: inside ? 1 : 0, transition: "opacity 150ms" }}
    >
      <div className="-translate-x-[3px] -translate-y-[3px] drop-shadow">
        {cursor ?? <Arrow />}
      </div>
    </div>
  );

  if (global)
    return (
      <>
        {children}
        {cursorEl}
      </>
    );
  return (
    <div
      ref={areaRef}
      className={["relative overflow-hidden", className].join(" ")}
      style={enabled ? { cursor: "none" } : undefined}
      onPointerMove={(e) => {
        if (!enabled || e.pointerType !== "mouse") return;
        const r = areaRef.current?.getBoundingClientRect();
        if (r) target.current = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (!inside) setInside(true);
      }}
      onPointerLeave={() => setInside(false)}
    >
      {children}
      {cursorEl}
    </div>
  );
}

interface FollowingPointerProps {
  children: ReactNode;
  /** ラベルに出す名前 */
  name: ReactNode;
  color?: string;
  className?: string;
}

export function FollowingPointer({
  children,
  name,
  color = "#0ea5e9",
  className = "",
}: FollowingPointerProps) {
  const enabled = useCursorEnabled();
  const areaRef = useRef<HTMLDivElement>(null);
  const curRef = useRef<HTMLDivElement>(null);
  const target = useRef<{ x: number; y: number } | null>(null);
  const [inside, setInside] = useState(false);
  useSpringFollower(
    enabled,
    curRef,
    target,
    { stiffness: 260, damping: 26 },
    false,
  );

  return (
    <div
      ref={areaRef}
      className={["relative", className].join(" ")}
      style={enabled ? { cursor: "none" } : undefined}
      onPointerMove={(e) => {
        if (!enabled || e.pointerType !== "mouse") return;
        const r = areaRef.current?.getBoundingClientRect();
        if (r) target.current = { x: e.clientX - r.left, y: e.clientY - r.top };
        if (!inside) setInside(true);
      }}
      onPointerLeave={() => setInside(false)}
    >
      {children}
      {enabled && (
        <div
          ref={curRef}
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 z-50"
          style={{
            opacity: inside ? 1 : 0,
            transform: "scale(0.6)",
            transition: "opacity 150ms",
          }}
        >
          <Arrow color={color} />
          <span
            className="ml-4 inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold text-white shadow"
            style={{ backgroundColor: color }}
          >
            {name}
          </span>
        </div>
      )}
    </div>
  );
}
