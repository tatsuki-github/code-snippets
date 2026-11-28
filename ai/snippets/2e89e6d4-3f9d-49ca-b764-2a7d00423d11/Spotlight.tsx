/**
 * Spotlight — 舞台照明のような光の演出（斜めのスポットライト・左右から揺れる光・上から差す光の筋・ランプで照らす見出し）
 *
 * 設計参考: Aceternity Spotlight, Aceternity Spotlight New, Aceternity Lamp Section Header, Magic UI Light Rays
 * - Spotlight は SVG の楕円をぼかして斜めに置き、表示時に一度だけふわっと現れる
 * - SpotlightNew は左右それぞれ 3 枚の放射グラデーションを重ね、ゆっくり左右に揺らす
 * - LightRays は光の筋の位置・角度・揺れをシード付き乱数（rayLayout）で決め、CSS アニメーションで揺らめかせる
 * - LampHeader は円錐グラデーションのランプが画面に入ったとき広がり、下の見出し（children）を照らす。ランプ部分だけ aria-hidden
 * - prefers-reduced-motion では揺れ・広がりをやめ、最終状態の光だけを表示する。色はすべて props で変えられる
 */

import {
  CSSProperties,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** シード付き乱数（mulberry32） */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Shell({
  children,
  className,
  style,
  reduced,
  layer,
}: {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  reduced: boolean;
  layer: ReactNode;
}) {
  const motion = reduced ? "reduce" : "full";
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={motion}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={style}
      >
        {layer}
      </div>
    );
  }
  return (
    <div
      data-motion={motion}
      className={cx("relative overflow-hidden", className)}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/* ------------------------------ Spotlight ------------------------------ */

export interface SpotlightProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 光の色 */
  fill?: string;
  /** 光が差し込む角 */
  from?: "top-left" | "top-right";
  /** 光の不透明度 */
  opacity?: number;
}

export function Spotlight({
  children,
  className,
  style,
  fill = "rgb(255 255 255)",
  from = "top-left",
  opacity = 0.21,
}: SpotlightProps) {
  const reduced = useReducedMotion();
  const id = `spot-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const right = from === "top-right";
  const layer = (
    <>
      <style>{`@keyframes spotlight-in{from{opacity:0;transform:var(--spot-base) translate(-12%,-12%) scale(0.6)}to{opacity:1;transform:var(--spot-base)}}`}</style>
      <svg
        data-spotlight=""
        viewBox="0 0 3787 2842"
        fill="none"
        className="absolute h-[169%] w-[138%] lg:w-[84%]"
        style={
          {
            top: "-40%",
            left: right ? undefined : "-20%",
            right: right ? "-20%" : undefined,
            "--spot-base": right ? "scaleX(-1)" : "scaleX(1)",
            transform: right ? "scaleX(-1)" : undefined,
            animation: reduced ? undefined : "spotlight-in 2s ease 0.4s both",
          } as CSSProperties
        }
      >
        <defs>
          <filter
            id={id}
            x="0"
            y="0"
            width="3787"
            height="2842"
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur stdDeviation="151" />
          </filter>
        </defs>
        <g filter={`url(#${id})`}>
          <ellipse
            cx="1924.71"
            cy="273.501"
            rx="1924.71"
            ry="273.501"
            transform="matrix(-0.822377 -0.568943 -0.568943 0.822377 3631.88 2291.09)"
            fill={fill}
            fillOpacity={opacity}
          />
        </g>
      </svg>
    </>
  );
  return (
    <Shell reduced={reduced} className={className} style={style} layer={layer}>
      {children}
    </Shell>
  );
}

/* ------------------------------ SpotlightNew ------------------------------ */

export interface SpotlightNewProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 3 枚の光（濃い順）の色 */
  colors?: [string, string, string];
  /** 光の長さ（px） */
  width?: number;
  height?: number;
  /** 揺れ幅（px） */
  xOffset?: number;
  /** 1 往復の秒数 */
  duration?: number;
}

export function SpotlightNew({
  children,
  className,
  style,
  colors = [
    "hsla(210, 100%, 85%, .08)",
    "hsla(210, 100%, 85%, .06)",
    "hsla(210, 100%, 85%, .04)",
  ],
  width = 560,
  height = 1380,
  xOffset = 100,
  duration = 7,
}: SpotlightNewProps) {
  const reduced = useReducedMotion();
  const side = (dir: 1 | -1) => (
    <div
      data-spotlight-side={dir === 1 ? "left" : "right"}
      className={cx(
        "absolute top-0 h-full w-full",
        dir === 1 ? "left-0" : "right-0",
      )}
      style={{
        animationName: reduced
          ? undefined
          : dir === 1
            ? "spn-sway-l"
            : "spn-sway-r",
        animationDuration: `${duration}s`,
        animationTimingFunction: "ease-in-out",
        animationIterationCount: "infinite",
        animationDirection: "alternate",
      }}
    >
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={cx("absolute top-0", dir === 1 ? "left-0" : "right-0")}
          style={{
            width: i === 0 ? width : width / 2,
            height,
            transform: `translateY(-350px) rotate(${dir * -45}deg)${i === 2 ? ` translateX(${dir * -20}%)` : ""}`,
            transformOrigin: dir === 1 ? "top left" : "top right",
            background:
              i === 0
                ? `radial-gradient(68.54% 68.72% at 55.02% 31.46%, ${colors[0]} 0, ${colors[1]} 50%, transparent 80%)`
                : `radial-gradient(50% 50% at 50% 50%, ${colors[i]} 0, ${colors[2]} 80%, transparent 100%)`,
          }}
        />
      ))}
    </div>
  );
  const layer = (
    <>
      <style>{`@keyframes spn-sway-l{from{transform:translateX(0)}to{transform:translateX(${xOffset}px)}}@keyframes spn-sway-r{from{transform:translateX(0)}to{transform:translateX(-${xOffset}px)}}`}</style>
      {side(1)}
      {side(-1)}
    </>
  );
  return (
    <Shell reduced={reduced} className={className} style={style} layer={layer}>
      {children}
    </Shell>
  );
}

/* ------------------------------ LightRays ------------------------------ */

/** 光の筋の配置（左端からの %・傾き・幅・揺れの秒数と遅れ・濃さ） */
export function rayLayout(count: number, seed = 3, spread = 30) {
  const rand = seededRandom(seed);
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const left =
      ((i + 0.5) / Math.max(1, count)) * 100 +
      (rand() - 0.5) * (60 / Math.max(1, count));
    return {
      left: +left.toFixed(2),
      angle: +((left / 100 - 0.5) * -spread + (rand() - 0.5) * 6).toFixed(2),
      width: Math.round(40 + rand() * 90),
      duration: +(5 + rand() * 6).toFixed(2),
      delay: +(-rand() * 8).toFixed(2),
      opacity: +(0.35 + rand() * 0.5).toFixed(2),
    };
  });
}

export interface LightRaysProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  count?: number;
  color?: string;
  /** ぼかし（px） */
  blur?: number;
  /** 筋の長さ（親の高さに対する %） */
  length?: number;
  seed?: number;
}

export function LightRays({
  children,
  className,
  style,
  count = 7,
  color = "rgb(160 210 255 / 0.25)",
  blur = 36,
  length = 90,
  seed = 3,
}: LightRaysProps) {
  const reduced = useReducedMotion();
  const layer = (
    <>
      <style>{`@keyframes light-ray-sway{0%{opacity:var(--ray-o);transform:translateX(-50%) rotate(var(--ray-a))}50%{opacity:calc(var(--ray-o) * 0.4);transform:translateX(-50%) rotate(calc(var(--ray-a) + 4deg))}100%{opacity:var(--ray-o);transform:translateX(-50%) rotate(var(--ray-a))}}`}</style>
      <div
        className="absolute inset-x-0 top-0 h-24"
        style={{
          background: `radial-gradient(ellipse at top, ${color}, transparent 70%)`,
        }}
      />
      {rayLayout(count, seed).map((r, i) => (
        <div
          key={i}
          data-light-ray=""
          className="absolute top-[-10%] rounded-full"
          style={
            {
              "--ray-o": r.opacity,
              "--ray-a": `${r.angle}deg`,
              left: `${r.left}%`,
              width: r.width,
              height: `${length}%`,
              opacity: r.opacity,
              transform: `translateX(-50%) rotate(${r.angle}deg)`,
              transformOrigin: "top center",
              background: `linear-gradient(to bottom, ${color}, transparent)`,
              filter: `blur(${blur}px)`,
              mixBlendMode: "screen",
              animationName: reduced ? undefined : "light-ray-sway",
              animationDuration: `${r.duration}s`,
              animationDelay: `${r.delay}s`,
              animationTimingFunction: "ease-in-out",
              animationIterationCount: "infinite",
            } as CSSProperties
          }
        />
      ))}
    </>
  );
  return (
    <Shell reduced={reduced} className={className} style={style} layer={layer}>
      {children}
    </Shell>
  );
}

/* ------------------------------ LampHeader ------------------------------ */

export interface LampHeaderProps {
  /** 照らされる見出し・本文 */
  children: ReactNode;
  className?: string;
  /** ランプの光の色 */
  color?: string;
  /** 背景色（ランプの縁を溶け込ませる色） */
  background?: string;
}

/** ランプが画面に入ったら光を広げる */
export function LampHeader({
  children,
  className,
  color = "rgb(34 211 238)",
  background = "rgb(2 6 23)",
}: LampHeaderProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setLit(true);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setLit(true);
        io.disconnect();
      }
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const on = lit || reduced;
  const transition = reduced
    ? "none"
    : "width 0.8s ease-in-out 0.3s, opacity 0.8s ease-in-out 0.3s";
  const wide = on ? "30rem" : "15rem";
  const narrow = on ? "16rem" : "8rem";
  return (
    <section
      data-motion={reduced ? "reduce" : "full"}
      data-lit={on ? "true" : "false"}
      className={cx(
        "relative flex min-h-[28rem] w-full flex-col items-center justify-start overflow-hidden rounded-md",
        className,
      )}
      style={{ background }}
    >
      <div
        ref={ref}
        aria-hidden
        className="pointer-events-none relative flex h-56 w-full scale-y-125 items-center justify-center"
      >
        <div
          className="absolute right-1/2 h-56"
          style={{
            width: wide,
            opacity: on ? 1 : 0.5,
            transition,
            backgroundImage: `conic-gradient(from 70deg at center top, ${color}, transparent, transparent)`,
          }}
        >
          <div
            className="absolute bottom-0 left-0 h-40 w-full"
            style={{
              background,
              maskImage: "linear-gradient(to top, #fff, transparent)",
              WebkitMaskImage: "linear-gradient(to top, #fff, transparent)",
            }}
          />
          <div
            className="absolute bottom-0 left-0 h-full w-40"
            style={{
              background,
              maskImage: "linear-gradient(to right, #fff, transparent)",
              WebkitMaskImage: "linear-gradient(to right, #fff, transparent)",
            }}
          />
        </div>
        <div
          className="absolute left-1/2 h-56"
          style={{
            width: wide,
            opacity: on ? 1 : 0.5,
            transition,
            backgroundImage: `conic-gradient(from 290deg at center top, transparent, transparent, ${color})`,
          }}
        >
          <div
            className="absolute bottom-0 right-0 h-full w-40"
            style={{
              background,
              maskImage: "linear-gradient(to left, #fff, transparent)",
              WebkitMaskImage: "linear-gradient(to left, #fff, transparent)",
            }}
          />
          <div
            className="absolute bottom-0 right-0 h-40 w-full"
            style={{
              background,
              maskImage: "linear-gradient(to top, #fff, transparent)",
              WebkitMaskImage: "linear-gradient(to top, #fff, transparent)",
            }}
          />
        </div>
        <div
          className="absolute top-1/2 h-48 w-full translate-y-12 scale-x-150 blur-2xl"
          style={{ background }}
        />
        <div
          className="absolute top-1/2 h-36 w-[28rem] -translate-y-1/2 rounded-full opacity-50 blur-3xl"
          style={{ background: color }}
        />
        <div
          className="absolute h-36 -translate-y-24 rounded-full blur-2xl"
          style={{ width: narrow, transition, background: color, opacity: 0.8 }}
        />
        <div
          className="absolute h-0.5 -translate-y-28"
          style={{ width: wide, transition, background: color }}
        />
        <div
          className="absolute h-44 w-full -translate-y-[12.5rem]"
          style={{ background }}
        />
      </div>
      <div className="relative z-10 -mt-20 flex flex-col items-center px-5 text-center">
        {children}
      </div>
    </section>
  );
}
