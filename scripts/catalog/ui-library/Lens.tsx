/**
 * Lens — ホバー位置を円形に拡大して見せるレンズ（キーボードでも移動できる）
 *
 * 設計参考: Magic UI Lens, Aceternity UI Lens
 * - 中身を 2 枚描き、上の 1 枚を円で切り抜いて transform: scale で拡大する。拡大の中心はレンズの中心に合わせる（lensView）
 * - 拡大側の複製は aria-hidden + inert（読み上げ・フォーカスが二重にならない。React 18 でも警告が出ないよう inert は effect で付ける）
 * - 枠は tabIndex=0 の group。フォーカス中は矢印キーで移動（Shift で大きく）、+ / - で倍率、Esc で隠す。倍率は読み上げで知らせる
 * - prefers-reduced-motion ではレンズの出し入れのトランジションを止める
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

export interface Point {
  x: number;
  y: number;
}

/** 点を枠の中（0〜w, 0〜h）に収める */
export function clampPoint(p: Point, width: number, height: number): Point {
  return {
    x: Math.max(0, Math.min(width, p.x)),
    y: Math.max(0, Math.min(height, p.y)),
  };
}

/** 矢印キーでの移動先（矢印以外は null） */
export function moveByKey(
  p: Point,
  key: string,
  step: number,
  width: number,
  height: number,
): Point | null {
  const d: Record<string, Point> = {
    ArrowLeft: { x: -step, y: 0 },
    ArrowRight: { x: step, y: 0 },
    ArrowUp: { x: 0, y: -step },
    ArrowDown: { x: 0, y: step },
  };
  const v = d[key];
  return v ? clampPoint({ x: p.x + v.x, y: p.y + v.y }, width, height) : null;
}

/** レンズ（直径 size）の位置と、中の拡大コピーの配置 */
export function lensView(p: Point, zoom: number, size: number) {
  const r = size / 2;
  return {
    lens: { left: p.x - r, top: p.y - r, width: size, height: size },
    // 拡大コピーはレンズの左上を原点に置き直し、p を中心に拡大する
    content: {
      left: -(p.x - r),
      top: -(p.y - r),
      transformOrigin: `${p.x}px ${p.y}px`,
      transform: `scale(${zoom})`,
    },
  };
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

export interface LensProps {
  children: ReactNode;
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
  /** レンズの直径（px） */
  size?: number;
  /** 常に表示しておく（defaultPosition に置く） */
  isStatic?: boolean;
  defaultPosition?: Point;
  "aria-label"?: string;
  className?: string;
}

export function Lens({
  children,
  zoom: initialZoom = 2,
  minZoom = 1.25,
  maxZoom = 5,
  size = 160,
  isStatic = false,
  defaultPosition,
  "aria-label": ariaLabel = "拡大レンズ",
  className = "",
}: LensProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Point>(
    defaultPosition ?? { x: size / 2, y: size / 2 },
  );
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [visible, setVisible] = useState(isStatic);
  const [zoom, setZoom] = useState(initialZoom);
  const reduced = useReducedMotion();
  const hintId = useId();
  const copyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    copyRef.current?.setAttribute("inert", "");
  }, []);

  const measure = () => {
    const el = rootRef.current;
    if (!el) return { width: 0, height: 0 };
    const r = el.getBoundingClientRect();
    const next = { width: r.width, height: r.height };
    setBox((b) =>
      b.width === next.width && b.height === next.height ? b : next,
    );
    return next;
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setBox((b) =>
      b.width === r.width && b.height === r.height
        ? b
        : { width: r.width, height: r.height },
    );
    setPos(
      clampPoint(
        { x: e.clientX - r.left, y: e.clientY - r.top },
        r.width,
        r.height,
      ),
    );
    setVisible(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const b = box.width ? box : measure();
    const moved = moveByKey(
      pos,
      e.key,
      e.shiftKey ? 40 : 10,
      b.width,
      b.height,
    );
    if (moved) {
      e.preventDefault();
      setPos(moved);
      setVisible(true);
      return;
    }
    if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      setZoom((z) => Math.min(maxZoom, Number((z + 0.25).toFixed(2))));
      setVisible(true);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      setZoom((z) => Math.max(minZoom, Number((z - 0.25).toFixed(2))));
      setVisible(true);
    } else if (e.key === "Escape" && !isStatic) {
      setVisible(false);
    }
  };

  const view = lensView(pos, zoom, size);

  return (
    <div
      ref={rootRef}
      role="group"
      tabIndex={0}
      aria-label={ariaLabel}
      aria-describedby={hintId}
      data-motion={reduced ? "reduced" : "full"}
      data-lens-visible={visible || undefined}
      onPointerMove={onPointerMove}
      onPointerLeave={() => !isStatic && setVisible(false)}
      onFocus={() => {
        const b = measure();
        if (!visible && b.width)
          setPos((p) =>
            defaultPosition ? p : { x: b.width / 2, y: b.height / 2 },
          );
        setVisible(true);
      }}
      onBlur={() => !isStatic && setVisible(false)}
      onKeyDown={onKeyDown}
      className={[
        "relative overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
        className,
      ].join(" ")}
    >
      {children}
      <span id={hintId} className="sr-only">
        矢印キーでレンズを動かし、+ と - で倍率を変えます。Esc で隠します。
      </span>
      <span className="sr-only" aria-live="polite">
        {visible ? `倍率 ${zoom.toFixed(2)} 倍` : ""}
      </span>
      <div
        aria-hidden="true"
        ref={copyRef}
        className="pointer-events-none absolute overflow-hidden rounded-full border-2 border-white shadow-xl"
        style={{
          ...view.lens,
          opacity: visible ? 1 : 0,
          transform: visible ? "scale(1)" : "scale(0.85)",
          transition: reduced
            ? "none"
            : "opacity 150ms ease, transform 150ms ease",
        }}
      >
        <div
          className="absolute"
          style={{
            ...view.content,
            width: box.width || undefined,
            height: box.height || undefined,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
