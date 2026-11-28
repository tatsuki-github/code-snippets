/**
 * RippleButton — 押した手応えや動きで反応するボタン 3 種（RippleButton / InteractiveHoverButton / MagneticButton）
 *
 * 設計参考: Magic UI Ripple Button, Magic UI Interactive Hover Button, Aceternity UI Magnetic Button
 * - どれも本物の <button>（type の既定は "button"）。disabled・フォーカスリングを備え、効果は aria-hidden の重ね要素
 * - 波紋は押した位置から、ボタンの一番遠い角まで届く大きさで広がる（キーボードで押したときは中央から）
 * - ホバーで入れ替わる矢印と背景は、キーボードフォーカス（focus-visible）でも同じ見た目になる
 * - 吸い寄せはマウスのときだけ動き、最大移動量を超えない。prefers-reduced-motion では波紋も吸い寄せも止める
 */

import {
  ButtonHTMLAttributes,
  MouseEvent,
  PointerEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const base =
  "relative inline-flex select-none items-center justify-center gap-2 overflow-hidden font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-50";

type Rect = { left: number; top: number; width: number; height: number };

/** 押した位置から一番遠い角まで届く円（左上座標と直径） */
export function rippleFrom(rect: Rect, clientX: number, clientY: number) {
  const x = clientX - rect.left;
  const y = clientY - rect.top;
  const dx = Math.max(x, rect.width - x);
  const dy = Math.max(y, rect.height - y);
  const size = Math.ceil(Math.hypot(dx, dy) * 2);
  return { x: x - size / 2, y: y - size / 2, size };
}

/** カーソル位置からの吸い寄せ量（中心からのずれ × 強さ、最大 max px） */
export function magneticOffset(
  rect: Rect,
  clientX: number,
  clientY: number,
  strength = 0.3,
  max = 12,
) {
  const clamp = (v: number) => Math.max(-max, Math.min(max, v));
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  return { x: clamp(dx * strength), y: clamp(dy * strength) };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

type Ripple = { id: number; x: number; y: number; size: number };

export interface RippleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  rippleColor?: string;
  /** 波紋が消えるまでのミリ秒 */
  duration?: number;
}

/** 押した位置から波紋が広がるボタン */
export function RippleButton({
  rippleColor = "rgba(255,255,255,.55)",
  duration = 600,
  type = "button",
  className,
  onPointerDown,
  onClick,
  children,
  disabled,
  ...rest
}: RippleButtonProps) {
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const nextId = useRef(0);
  const timers = useRef<number[]>([]);
  const reduced = useReducedMotion();
  useEffect(
    () => () => timers.current.forEach((t) => window.clearTimeout(t)),
    [],
  );

  const add = (r: Omit<Ripple, "id">) => {
    if (reduced) return;
    const id = nextId.current++;
    setRipples((list) => [...list, { ...r, id }]);
    timers.current.push(
      window.setTimeout(
        () => setRipples((list) => list.filter((x) => x.id !== id)),
        duration,
      ),
    );
  };

  return (
    <>
      <style>{`@keyframes rbtn-ripple{from{transform:scale(0);opacity:1}to{transform:scale(1);opacity:0}}@media (prefers-reduced-motion: reduce){[data-rbtn-ripple]{display:none}}`}</style>
      <button
        type={type}
        disabled={disabled}
        className={cx(
          base,
          "rounded-lg bg-indigo-600 px-6 py-3 text-white hover:bg-indigo-500",
          className,
        )}
        onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
          onPointerDown?.(e);
          add(
            rippleFrom(
              e.currentTarget.getBoundingClientRect(),
              e.clientX,
              e.clientY,
            ),
          );
        }}
        onClick={(e: MouseEvent<HTMLButtonElement>) => {
          // キーボード（Enter / Space）で押したときは detail が 0。中央から広げる
          if (e.detail === 0) {
            const r = e.currentTarget.getBoundingClientRect();
            add(rippleFrom(r, r.left + r.width / 2, r.top + r.height / 2));
          }
          onClick?.(e);
        }}
        {...rest}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
        >
          {ripples.map((r) => (
            <span
              key={r.id}
              data-rbtn-ripple=""
              className="absolute rounded-full"
              style={{
                left: r.x,
                top: r.y,
                width: r.size,
                height: r.size,
                background: rippleColor,
                animation: `rbtn-ripple ${duration}ms ease-out forwards`,
              }}
            />
          ))}
        </span>
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </button>
    </>
  );
}

export interface InteractiveHoverButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
}

const Arrow = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** ホバー（またはキーボードフォーカス）で点が広がって背景になり、文字が矢印付きに入れ替わるボタン */
export function InteractiveHoverButton({
  type = "button",
  className,
  children,
  ...rest
}: InteractiveHoverButtonProps) {
  const swap = "transition-all duration-300 motion-reduce:transition-none";
  return (
    <button
      type={type}
      className={cx(
        base,
        "group rounded-full border border-slate-300 bg-white px-6 py-2.5 text-slate-900",
        className,
      )}
      {...rest}
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute left-5 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-slate-900",
          "group-hover:left-0 group-hover:h-full group-hover:w-full group-hover:scale-150 group-focus-visible:left-0 group-focus-visible:h-full group-focus-visible:w-full group-focus-visible:scale-150",
          swap,
        )}
      />
      <span
        className={cx(
          "relative inline-block pl-4",
          swap,
          "group-hover:translate-x-12 group-hover:opacity-0 group-focus-visible:translate-x-12 group-focus-visible:opacity-0",
        )}
      >
        {children}
      </span>
      <span
        aria-hidden="true"
        className={cx(
          "absolute inset-0 z-10 flex translate-x-12 items-center justify-center gap-2 text-white opacity-0",
          swap,
          "group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100",
        )}
      >
        {children}
        <Arrow />
      </span>
    </button>
  );
}

export interface MagneticButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 中心からのずれに掛ける係数 */
  strength?: number;
  /** 最大移動量（px） */
  max?: number;
}

/** カーソルに少し吸い寄せられるボタン（マウスのときだけ） */
export function MagneticButton({
  strength = 0.3,
  max = 12,
  type = "button",
  className,
  style,
  onPointerMove,
  onPointerLeave,
  children,
  disabled,
  ...rest
}: MagneticButtonProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const reduced = useReducedMotion();
  return (
    <button
      type={type}
      disabled={disabled}
      data-magnetic={offset.x || offset.y ? "active" : "idle"}
      className={cx(
        base,
        "overflow-visible rounded-full bg-slate-900 px-6 py-3 text-white transition-transform duration-200 ease-out motion-reduce:transition-none",
        className,
      )}
      style={{ transform: `translate(${offset.x}px, ${offset.y}px)`, ...style }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        if (reduced || disabled || e.pointerType !== "mouse") return;
        setOffset(
          magneticOffset(
            e.currentTarget.getBoundingClientRect(),
            e.clientX,
            e.clientY,
            strength,
            max,
          ),
        );
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        setOffset({ x: 0, y: 0 });
      }}
      {...rest}
    >
      {children}
    </button>
  );
}
