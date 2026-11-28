/**
 * MovingBorder — 縁を光が走る・回る・光る装飾 5 種（MovingBorderButton / HoverBorderGradient / BorderBeam / ShineBorder / GlowingEffect）
 *
 * 設計参考: Aceternity UI Moving Border, Aceternity UI Hover Border Gradient, Aceternity UI Glowing Effect, Magic UI Border Beam, Magic UI Shine Border, Ant Design BorderBeam
 * - ボタン系（MovingBorderButton / HoverBorderGradient）は本物の <button>。type の既定は "button"、disabled とフォーカスリング付き
 * - BorderBeam / ShineBorder / GlowingEffect は position: relative の要素の中に置くだけで、その要素の縁を飾る（aria-hidden・pointer-events なし）
 * - 縁を走る光は、要素の実寸から角丸の矩形パスを作り、SVG の stroke-dashoffset で一周させる（周長に沿って等速）
 * - 縁だけを見せるのは mask（content-box と border-box の差）。中身の読みやすさは変えない
 * - prefers-reduced-motion では走る・回る・流れるを止め、静止した縁取りにする
 */

import {
  ButtonHTMLAttributes,
  CSSProperties,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

const focusRing =
  "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-sky-500 disabled:cursor-not-allowed disabled:opacity-50";

/** 幅・高さ・角丸半径から、角丸矩形の SVG パス（左上の直線部から時計回り）を作る */
export function roundedRectPath(
  w: number,
  h: number,
  r: number,
  inset = 0,
): string {
  const x = inset;
  const y = inset;
  const width = Math.max(0, w - inset * 2);
  const height = Math.max(0, h - inset * 2);
  const rr = Math.max(0, Math.min(r, width / 2, height / 2));
  const n = (v: number) => Math.round(v * 100) / 100;
  return [
    `M${n(x + rr)} ${n(y)}`,
    `H${n(x + width - rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x + width)} ${n(y + rr)}`,
    `V${n(y + height - rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x + width - rr)} ${n(y + height)}`,
    `H${n(x + rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x)} ${n(y + height - rr)}`,
    `V${n(y + rr)}`,
    `A${n(rr)} ${n(rr)} 0 0 1 ${n(x + rr)} ${n(y)}`,
    "Z",
  ].join(" ");
}

/** 要素の中心から見たポインターの角度（度。上 = 0、時計回り） */
export function pointerAngle(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
): number {
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** ポインターが要素の近く（proximity px 以内）にあるか、中心付近（inactiveZone = 短辺の割合）を除いて判定し、光らせる角度を返す */
export function glowState(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
  proximity = 64,
  inactiveZone = 0.5,
) {
  const cx0 = rect.left + rect.width / 2;
  const cy0 = rect.top + rect.height / 2;
  const inner = (Math.min(rect.width, rect.height) / 2) * inactiveZone;
  if (Math.hypot(clientX - cx0, clientY - cy0) < inner)
    return { active: false, angle: 0 };
  const near =
    clientX > rect.left - proximity &&
    clientX < rect.left + rect.width + proximity &&
    clientY > rect.top - proximity &&
    clientY < rect.top + rect.height + proximity;
  return { active: near, angle: pointerAngle(rect, clientX, clientY) };
}

const keyframes = `@keyframes mbdr-dash{to{stroke-dashoffset:-100}}@keyframes mbdr-shine{0%{background-position:0% 0%}50%{background-position:100% 100%}100%{background-position:0% 0%}}@media (prefers-reduced-motion: reduce){[data-mbdr-fx]{animation:none!important}}`;

const borderMask = (width: number): CSSProperties => ({
  padding: width,
  WebkitMask:
    "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
  WebkitMaskComposite: "xor",
  mask: "linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)",
});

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

/** 親要素の実寸を測って、縁に沿った光の線を SVG で描く */
function BorderTrace({
  radius,
  length,
  duration,
  colorFrom,
  colorTo,
  strokeWidth,
  delay = 0,
  className,
}: {
  radius: number;
  length: number;
  duration: number;
  colorFrom: string;
  colorTo: string;
  strokeWidth: number;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const gid = `mbdr-g${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      setSize((s) =>
        w > 0 && h > 0 ? (s && s.w === w && s.h === h ? s : { w, h }) : null,
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const dash = Math.max(1, Math.min(90, length));
  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={cx(
        "pointer-events-none absolute inset-0 rounded-[inherit]",
        className,
      )}
    >
      {size && (
        <svg
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="absolute inset-0 overflow-visible"
        >
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={colorFrom} />
              <stop offset="100%" stopColor={colorTo} />
            </linearGradient>
          </defs>
          <path
            data-mbdr-fx="dash"
            d={roundedRectPath(size.w, size.h, radius, strokeWidth / 2)}
            pathLength={100}
            fill="none"
            stroke={`url(#${gid})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${dash} ${100 - dash}`}
            style={{
              animation: `mbdr-dash ${duration}s linear ${delay}s infinite`,
              filter: `drop-shadow(0 0 4px ${colorFrom})`,
            }}
          />
        </svg>
      )}
    </span>
  );
}

export interface MovingBorderButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 1 周の秒数 */
  duration?: number;
  /** 角丸（px） */
  borderRadius?: number;
  color?: string;
  children?: ReactNode;
}

/** 光の点が縁を一周し続けるボタン */
export function MovingBorderButton({
  duration = 4,
  borderRadius = 14,
  color = "#38bdf8",
  type = "button",
  className,
  style,
  children,
  ...rest
}: MovingBorderButtonProps) {
  return (
    <>
      <style>{keyframes}</style>
      <button
        type={type}
        className={cx(
          "relative inline-flex items-center justify-center gap-2 border border-slate-700 bg-slate-950 px-6 py-3 font-medium text-white",
          focusRing,
          className,
        )}
        style={{ borderRadius, ...style }}
        {...rest}
      >
        <BorderTrace
          radius={borderRadius}
          length={10}
          duration={duration}
          colorFrom={color}
          colorTo="#ffffff"
          strokeWidth={2}
          className="-m-px"
        />
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </button>
    </>
  );
}

export interface HoverBorderGradientProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 何もしていないときに縁が 1 周する秒数（0 で止める） */
  duration?: number;
  highlight?: string;
  children?: ReactNode;
}

/** 縁のグラデーションがゆっくり回り、ホバー中はポインターの方向へ向くボタン */
export function HoverBorderGradient({
  duration = 4,
  highlight = "#60a5fa",
  type = "button",
  className,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  children,
  ...rest
}: HoverBorderGradientProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const angle = useRef(0);
  const hovering = useRef(false);
  const reduced = useReducedMotion();
  const set = (deg: number) => {
    angle.current = deg;
    ref.current?.style.setProperty("--hbg-angle", `${deg}deg`);
  };
  useEffect(() => {
    if (reduced || !duration || typeof requestAnimationFrame === "undefined")
      return;
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      if (last && !hovering.current)
        set((angle.current + ((t - last) / (duration * 1000)) * 360) % 360);
      last = t;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, duration]);

  return (
    <button
      ref={ref}
      type={type}
      className={cx(
        "group relative inline-flex items-center justify-center rounded-full p-px font-medium",
        focusRing,
        className,
      )}
      style={{ ["--hbg-angle" as string]: "0deg" } as CSSProperties}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        hovering.current = true;
        set(
          pointerAngle(
            e.currentTarget.getBoundingClientRect(),
            e.clientX,
            e.clientY,
          ),
        );
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        hovering.current = false;
      }}
      onFocus={(e) => {
        onFocus?.(e);
        hovering.current = true;
      }}
      onBlur={(e) => {
        onBlur?.(e);
        hovering.current = false;
      }}
      {...rest}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-70 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        style={{
          background: `conic-gradient(from calc(var(--hbg-angle) - 60deg), transparent 0deg, ${highlight} 60deg, transparent 120deg, #334155 120deg 360deg)`,
        }}
      />
      <span className="relative z-10 inline-flex items-center gap-2 rounded-[inherit] bg-slate-950 px-6 py-2.5 text-white">
        {children}
      </span>
    </button>
  );
}

export interface BorderBeamProps {
  /** 光の長さ（周長に対する %） */
  size?: number;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  borderWidth?: number;
  /** 親の角丸（px） */
  radius?: number;
  className?: string;
}

/** 親要素（position: relative）の縁を光の筋が走り続ける。何枚か重ねると複数の筋になる */
export function BorderBeam({
  size = 18,
  duration = 6,
  delay = 0,
  colorFrom = "#f59e0b",
  colorTo = "#8b5cf6",
  borderWidth = 1.5,
  radius = 12,
  className,
}: BorderBeamProps) {
  return (
    <>
      <style>{keyframes}</style>
      <BorderTrace
        radius={radius}
        length={size}
        duration={duration}
        delay={delay}
        colorFrom={colorFrom}
        colorTo={colorTo}
        strokeWidth={borderWidth}
        className={className}
      />
    </>
  );
}

export interface ShineBorderProps {
  colors?: string[];
  borderWidth?: number;
  duration?: number;
  className?: string;
}

/** 親要素（position: relative）の縁を光沢がゆっくり流れる */
export function ShineBorder({
  colors = ["#a78bfa", "#f472b6", "#fbbf24"],
  borderWidth = 1.5,
  duration = 12,
  className,
}: ShineBorderProps) {
  return (
    <>
      <style>{keyframes}</style>
      <span
        aria-hidden="true"
        data-mbdr-fx="shine"
        className={cx(
          "pointer-events-none absolute inset-0 rounded-[inherit]",
          className,
        )}
        style={{
          ...borderMask(borderWidth),
          backgroundImage: `radial-gradient(transparent, transparent, ${colors.join(", ")}, transparent, transparent)`,
          backgroundSize: "300% 300%",
          animation: `mbdr-shine ${duration}s linear infinite`,
        }}
      />
    </>
  );
}

export interface GlowingEffectProps {
  /** 要素の外側、何 px までカーソルが近づいたら光らせるか */
  proximity?: number;
  /** 中心付近の光らせない範囲（短辺の半分に対する割合） */
  inactiveZone?: number;
  /** 光る弧の広さ（度） */
  spread?: number;
  borderWidth?: number;
  colors?: string[];
  className?: string;
}

/** カーソルに近い側の縁が光る。親要素（position: relative）の中に置く */
export function GlowingEffect({
  proximity = 64,
  inactiveZone = 0.4,
  spread = 40,
  borderWidth = 2,
  colors = ["#f472b6", "#f59e0b", "#22d3ee"],
  className,
}: GlowingEffectProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") return;
    let raf = 0;
    let point: { x: number; y: number } | null = null;
    const update = () => {
      raf = 0;
      if (!point) return;
      const s = glowState(
        el.getBoundingClientRect(),
        point.x,
        point.y,
        proximity,
        inactiveZone,
      );
      setActive(s.active);
      el.style.setProperty("--glow-angle", `${s.angle}deg`);
    };
    const onMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen")
        return;
      point = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("scroll", update);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [proximity, inactiveZone]);
  const stops = colors.join(", ");
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-glow={active ? "on" : "off"}
      className={cx(
        "pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300 motion-reduce:transition-none",
        active ? "opacity-100" : "opacity-0",
        className,
      )}
      style={{
        ...borderMask(borderWidth),
        ["--glow-angle" as string]: "0deg",
        background: `conic-gradient(from calc(var(--glow-angle) - ${spread}deg), transparent 0deg, ${stops}, transparent ${spread * 2}deg, transparent 360deg)`,
        filter: reduced
          ? undefined
          : "drop-shadow(0 0 6px rgba(244,114,182,.6))",
      }}
    />
  );
}
