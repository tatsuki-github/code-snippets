/**
 * Highlighter — 文章中の語を手書き風の蛍光ペン・下線・丸囲み・枠・ポインタ・波線で強調する部品群
 *
 * 設計参考: Magic UI Highlighter, Aceternity Pointer Highlight, Aceternity Hero Highlight, Aceternity Squiggly Text
 * - Highlighter は語の大きさを測り（ResizeObserver）、少し揺らした手書き風の線（roughPaths: 種別ごとの SVG パス、乱数は seed 固定で SSR と一致）を stroke-dashoffset で描き込む。表示範囲に入ったら開始
 * - PointerHighlight は枠線が伸びて語を囲み、右下に矢印ポインタが現れる。HeroHighlight は背景のドットがポインタの周りだけ明るくなる区画で、中の Highlight は文字の背後のマーカーが左から伸びる
 * - SquigglyText は波線（SVG の data URI）の下線を横に流し続ける
 * - 強調線はすべて装飾として aria-hidden。文字は分割せずそのまま読ませる
 * - prefers-reduced-motion では描画・伸び・流れのアニメーションをせず、描き終わった状態を静的に表示する
 */

import {
  CSSProperties,
  ElementType,
  PointerEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 次のフレームで fn を呼ぶ（requestAnimationFrame が無い環境では setTimeout）。戻り値で取り消す */
function nextFrame(fn: () => void): () => void {
  if (typeof window.requestAnimationFrame === "function") {
    const id = window.requestAnimationFrame(fn);
    return () => window.cancelAnimationFrame(id);
  }
  const id = window.setTimeout(fn, 16);
  return () => window.clearTimeout(id);
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** 表示範囲に入ったら true（enabled=false なら描画直後に true） */
function useStartOnView(
  ref: { current: Element | null },
  enabled: boolean,
): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on) return;
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver === "undefined") {
      return nextFrame(() => setOn(true));
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setOn(true);
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, enabled, on]);
  return on;
}

/** seed から決まった乱数列を返す（mulberry32） */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type HighlightAction =
  | "highlight"
  | "underline"
  | "strike-through"
  | "crossed-off"
  | "box"
  | "circle"
  | "bracket";

const f1 = (n: number) => Math.round(n * 10) / 10;

/** 手書き風の線のパス（iterations 本、少しずつずらす） */
export function roughPaths(
  action: HighlightAction,
  w: number,
  h: number,
  opts: {
    padding?: number;
    iterations?: number;
    seed?: number;
    roughness?: number;
  } = {},
): string[] {
  if (w <= 0 || h <= 0) return [];
  const pad = opts.padding ?? 4;
  const n = Math.max(1, opts.iterations ?? 2);
  const rand = seededRandom(opts.seed ?? 1);
  const r = opts.roughness ?? 1.5;
  const j = () => (rand() - 0.5) * 2 * r;
  const line = (x0: number, y0: number, x1: number, y1: number) =>
    `M${f1(x0 + j())} ${f1(y0 + j())} Q${f1((x0 + x1) / 2 + j())} ${f1((y0 + y1) / 2 + j() * 1.5)} ${f1(x1 + j())} ${f1(y1 + j())}`;
  const out: string[] = [];
  for (let k = 0; k < n; k++) {
    switch (action) {
      case "highlight":
        out.push(line(-pad, h / 2, w + pad, h / 2));
        break;
      case "underline":
        out.push(line(-pad / 2, h + pad / 2, w + pad / 2, h + pad / 2));
        break;
      case "strike-through":
        out.push(line(-pad / 2, h * 0.55, w + pad / 2, h * 0.55));
        break;
      case "crossed-off":
        out.push(
          `${line(-pad / 2, -pad / 2, w + pad / 2, h + pad / 2)} ${line(w + pad / 2, -pad / 2, -pad / 2, h + pad / 2)}`,
        );
        break;
      case "box": {
        const x0 = -pad,
          y0 = -pad,
          x1 = w + pad,
          y1 = h + pad;
        out.push(
          [
            line(x0, y0, x1, y0),
            line(x1, y0, x1, y1),
            line(x1, y1, x0, y1),
            line(x0, y1, x0, y0),
          ].join(" "),
        );
        break;
      }
      case "bracket": {
        const x0 = -pad,
          x1 = w + pad,
          y0 = -pad / 2,
          y1 = h + pad / 2,
          t = Math.min(10, w / 6);
        out.push(
          `M${f1(x0 + t + j())} ${f1(y0)} L${f1(x0 + j())} ${f1(y0 + j())} L${f1(x0 + j())} ${f1(y1 + j())} L${f1(x0 + t + j())} ${f1(y1)} M${f1(x1 - t + j())} ${f1(y0)} L${f1(x1 + j())} ${f1(y0 + j())} L${f1(x1 + j())} ${f1(y1 + j())} L${f1(x1 - t + j())} ${f1(y1)}`,
        );
        break;
      }
      case "circle": {
        const cx0 = w / 2,
          cy0 = h / 2,
          rx = w / 2 + pad * 1.5,
          ry = h / 2 + pad * 1.2;
        const start = -Math.PI / 2 + rand() * 0.6,
          steps = 28,
          turn = Math.PI * 2 * 1.08;
        const pts: string[] = [];
        for (let s = 0; s <= steps; s++) {
          const a = start + (turn * s) / steps;
          const wobble = 1 + (rand() - 0.5) * 0.06;
          pts.push(
            `${f1(cx0 + Math.cos(a) * rx * wobble)} ${f1(cy0 + Math.sin(a) * ry * wobble)}`,
          );
        }
        out.push(`M${pts[0]} L${pts.slice(1).join(" L")}`);
        break;
      }
    }
  }
  return out;
}

export interface HighlighterProps {
  children: ReactNode;
  action?: HighlightAction;
  color?: string;
  strokeWidth?: number;
  /** 1 本を描く秒数 */
  duration?: number;
  iterations?: number;
  padding?: number;
  /** 表示範囲に入ってから描く（false なら描画直後） */
  isView?: boolean;
  seed?: number;
  as?: ElementType;
  className?: string;
}

export function Highlighter({
  children,
  action = "highlight",
  color = "#fde047",
  strokeWidth = 2,
  duration = 0.6,
  iterations = 2,
  padding = 3,
  isView = true,
  seed = 7,
  as: Tag = "span",
  className,
}: HighlighterProps) {
  const ref = useRef<Element | null>(null);
  const reduced = useReducedMotion();
  const started = useStartOnView(ref, isView);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = el as HTMLElement;
    const measure = () =>
      setSize({ w: box.offsetWidth || 0, h: box.offsetHeight || 0 });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paths = roughPaths(action, size.w, size.h, {
    padding,
    iterations,
    seed,
  });
  const isMarker = action === "highlight";
  const shown = reduced || started;
  return (
    <Tag
      ref={(el: Element | null) => {
        ref.current = el;
      }}
      className={cx("relative isolate inline-block", className)}
      data-action={action}
    >
      {paths.length > 0 && (
        <svg
          aria-hidden="true"
          focusable="false"
          className={cx(
            "pointer-events-none absolute left-0 top-0 overflow-visible",
            isMarker ? "-z-10" : "z-10",
          )}
          width={size.w}
          height={size.h}
          style={isMarker ? { mixBlendMode: "multiply" } : undefined}
        >
          {paths.map((d, i) => (
            <path
              key={i}
              d={d}
              pathLength={1}
              fill="none"
              stroke={color}
              strokeWidth={isMarker ? Math.max(4, size.h * 0.8) : strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={isMarker ? 0.75 : 1}
              strokeDasharray="1 1"
              style={{
                strokeDashoffset: shown ? 0 : 1,
                transition: reduced
                  ? undefined
                  : `stroke-dashoffset ${duration}s ease-out ${i * duration * 0.8}s`,
              }}
            />
          ))}
        </svg>
      )}
      {children}
    </Tag>
  );
}

export interface PointerHighlightProps {
  children: ReactNode;
  /** 枠の線の色クラス */
  frameClassName?: string;
  pointerClassName?: string;
  as?: ElementType;
  className?: string;
}

export function PointerHighlight({
  children,
  frameClassName = "border-sky-500 bg-sky-500/10",
  pointerClassName = "text-sky-500",
  as: Tag = "span",
  className,
}: PointerHighlightProps) {
  const ref = useRef<Element | null>(null);
  const reduced = useReducedMotion();
  const started = useStartOnView(ref, true);
  const on = reduced || started;
  return (
    <Tag
      ref={(el: Element | null) => {
        ref.current = el;
      }}
      className={cx("relative inline-block px-1.5", className)}
      data-shown={on ? "" : undefined}
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute left-0 top-0 h-full border-2",
          frameClassName,
        )}
        style={{
          width: on ? "100%" : "0%",
          transition: reduced
            ? undefined
            : "width 0.7s cubic-bezier(.3,.7,.3,1)",
        }}
      />
      <svg
        aria-hidden="true"
        focusable="false"
        viewBox="0 0 24 24"
        className={cx(
          "pointer-events-none absolute -bottom-4 -right-4 h-5 w-5",
          pointerClassName,
        )}
        style={{
          opacity: on ? 1 : 0,
          transform: on ? "none" : "translate(-0.6em, -0.6em)",
          transition: reduced
            ? undefined
            : "opacity 0.3s ease 0.6s, transform 0.4s ease 0.6s",
        }}
      >
        <path
          d="M3 2l7.5 19 2.6-7.6L21 10.8z"
          fill="currentColor"
          stroke="white"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      </svg>
      <span className="relative">{children}</span>
    </Tag>
  );
}

export interface HeroHighlightProps {
  children: ReactNode;
  /** ふだんのドットの色 */
  dotColor?: string;
  /** ポインタの周りのドットの色 */
  activeDotColor?: string;
  /** 明るくなる範囲の半径（px） */
  radius?: number;
  className?: string;
}

const dots = (color: string): CSSProperties => ({
  backgroundImage: `radial-gradient(${color} 1px, transparent 1.5px)`,
  backgroundSize: "16px 16px",
});

/** 背景のドットがポインタの周りだけ明るくなる区画 */
export function HeroHighlight({
  children,
  dotColor = "#cbd5e1",
  activeDotColor = "#6366f1",
  radius = 160,
  className,
}: HeroHighlightProps) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
  };
  const mask = pos
    ? `radial-gradient(circle ${radius}px at ${pos.x}px ${pos.y}px, black 0%, transparent 100%)`
    : undefined;
  return (
    <div
      className={cx(
        "relative flex items-center justify-center overflow-hidden bg-white",
        className,
      )}
      onPointerMove={onMove}
      onPointerLeave={() => setPos(null)}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={dots(dotColor)}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          ...dots(activeDotColor),
          opacity: pos ? 1 : 0,
          maskImage: mask,
          WebkitMaskImage: mask,
          transition: "opacity 0.3s",
        }}
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}

export interface HighlightProps {
  children: ReactNode;
  from?: string;
  to?: string;
  duration?: number;
  delay?: number;
  className?: string;
}

/** 文字の背後のマーカーが左から伸びる */
export function Highlight({
  children,
  from = "#a5b4fc",
  to = "#f9a8d4",
  duration = 1.6,
  delay = 0.3,
  className,
}: HighlightProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const started = useStartOnView(ref, true);
  const on = reduced || started;
  return (
    <span
      ref={ref}
      data-shown={on ? "" : undefined}
      className={cx("relative inline rounded-md px-1 pb-0.5", className)}
      style={{
        backgroundImage: `linear-gradient(to right, ${from}, ${to})`,
        backgroundRepeat: "no-repeat",
        backgroundPosition: "left center",
        backgroundSize: on ? "100% 100%" : "0% 100%",
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
        transition: reduced
          ? undefined
          : `background-size ${duration}s cubic-bezier(.3,.7,.3,1) ${delay}s`,
      }}
    >
      {children}
    </span>
  );
}

/** 波線 1 周期ぶんの SVG（data URI） */
export function squiggleSvg(
  color: string,
  wavelength = 20,
  amplitude = 3,
  strokeWidth = 2,
): string {
  const h = amplitude * 2 + strokeWidth * 2;
  const mid = h / 2;
  const q = wavelength / 4;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${wavelength}' height='${h}' viewBox='0 0 ${wavelength} ${h}'><path d='M0 ${mid} Q ${q} ${mid - amplitude} ${q * 2} ${mid} T ${wavelength} ${mid}' fill='none' stroke='${color}' stroke-width='${strokeWidth}' stroke-linecap='round'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export interface SquigglyTextProps {
  children: ReactNode;
  color?: string;
  wavelength?: number;
  amplitude?: number;
  strokeWidth?: number;
  /** 1 周期流れる秒数 */
  speed?: number;
  as?: ElementType;
  className?: string;
}

/** 波線の下線が流れ続ける文字 */
export function SquigglyText({
  children,
  color = "#f43f5e",
  wavelength = 20,
  amplitude = 3,
  strokeWidth = 2,
  speed = 0.8,
  as: Tag = "span",
  className,
}: SquigglyTextProps) {
  const h = amplitude * 2 + strokeWidth * 2;
  const name = `sqg-flow-${wavelength}`;
  return (
    <>
      <Tag className={cx("relative inline-block", className)}>
        {children}
        <span
          aria-hidden="true"
          data-sqg=""
          className="pointer-events-none absolute left-0 right-0"
          style={{
            bottom: -h + 2,
            height: h,
            backgroundImage: squiggleSvg(
              color,
              wavelength,
              amplitude,
              strokeWidth,
            ),
            backgroundRepeat: "repeat-x",
            backgroundSize: `${wavelength}px ${h}px`,
            animationName: name,
            animationDuration: `${speed}s`,
            animationTimingFunction: "linear",
            animationIterationCount: "infinite",
          }}
        />
      </Tag>
      <style>{`@keyframes ${name}{to{background-position:${wavelength}px 0}}@media (prefers-reduced-motion: reduce){[data-sqg]{animation:none!important}}`}</style>
    </>
  );
}
