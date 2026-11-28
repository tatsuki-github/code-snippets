/**
 * AuroraBackground — オーロラのように揺らめく帯、ゆっくり漂う色の球（カーソル追従つき）、カードの縁を回るグラデーション
 *
 * 設計参考: Aceternity Aurora Background, Aceternity Background Gradient Animation, Aceternity Background Gradient
 * - AuroraBackground は色の縞を大きく引き伸ばし、ぼかして background-position を動かす。radial で片隅だけ見せる
 * - BackgroundGradientAnimation は色の球を別々の軌道（上下・円・左右）で動かし、interactive の球だけ rAF でカーソルに近づける（再描画なし）
 * - BackgroundGradient はカード・ボタンの後ろに大きなグラデーションを敷き、縁（borderWidth）とにじみ（ホバーで強まる）として見せる
 * - prefers-reduced-motion では帯・球・縁を止め、カーソル追従もしない。色はすべて props で変えられる
 * - 背景の層は aria-hidden・pointer-events-none。子要素ありなら中身を上に重ねる
 */

import {
  CSSProperties,
  PointerEvent,
  ReactNode,
  useEffect,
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

/** 色の並びから、繰り返す縞（オーロラの帯）のグラデーションを作る */
export function auroraGradient(colors: string[], angle = 100) {
  const list = colors.length ? colors : ["#3b82f6"];
  const step = 100 / (list.length * 2);
  const stops = list.flatMap((c, i) => [
    `${c} ${(i * 2 * step).toFixed(1)}%`,
    `${c} ${((i * 2 + 1) * step).toFixed(1)}%`,
  ]);
  return `repeating-linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

/** 現在値を目標へ factor の割合だけ近づける（カーソル追従のなめらかさ） */
export const easeToward = (current: number, target: number, factor = 0.08) =>
  current + (target - current) * factor;

/* ------------------------------ AuroraBackground ------------------------------ */

export interface AuroraBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  colors?: string[];
  /** 右上だけにオーロラを見せる */
  showRadialGradient?: boolean;
  /** 1 往復の秒数 */
  duration?: number;
  opacity?: number;
  /** ぼかし（px） */
  blur?: number;
}

export function AuroraBackground({
  children,
  className,
  style,
  colors = ["#3b82f6", "#a5b4fc", "#93c5fd", "#ddd6fe", "#60a5fa"],
  showRadialGradient = true,
  duration = 60,
  opacity = 0.5,
  blur = 10,
}: AuroraBackgroundProps) {
  const reduced = useReducedMotion();
  const aurora = auroraGradient(colors);
  const mask = showRadialGradient
    ? "radial-gradient(ellipse at 100% 0%, #000 10%, transparent 70%)"
    : undefined;
  const layer = (
    <div
      className="absolute inset-0"
      style={{ opacity, maskImage: mask, WebkitMaskImage: mask }}
    >
      <style>{`@keyframes aurora-flow{from{background-position:50% 50%,50% 50%}to{background-position:350% 50%,350% 50%}}`}</style>
      <div
        data-aurora=""
        className="absolute -inset-[10px]"
        style={{
          backgroundImage: `repeating-linear-gradient(100deg, rgb(255 255 255 / 0.9) 0%, rgb(255 255 255 / 0.9) 7%, transparent 10%, transparent 12%, rgb(255 255 255 / 0.9) 16%), ${aurora}`,
          backgroundSize: "300%, 200%",
          backgroundPosition: "50% 50%, 50% 50%",
          filter: `blur(${blur}px)`,
          mixBlendMode: "multiply",
          animationName: reduced ? undefined : "aurora-flow",
          animationDuration: `${duration}s`,
          animationTimingFunction: "linear",
          animationIterationCount: "infinite",
        }}
      />
    </div>
  );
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

/* ------------------------------ BackgroundGradientAnimation ------------------------------ */

export interface BackgroundGradientAnimationProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 背景のグラデーション（上 → 下） */
  from?: string;
  to?: string;
  /** 漂う球の色（最大 5 色） */
  colors?: string[];
  /** カーソルを追う球の色 */
  pointerColor?: string;
  /** 球の大きさ（親に対する %） */
  size?: number;
  /** カーソル追従の球を出す */
  interactive?: boolean;
  blendMode?: CSSProperties["mixBlendMode"];
}

const ORBITS = [
  { name: "bga-vertical", duration: 30, origin: "center center" },
  {
    name: "bga-circle",
    duration: 20,
    origin: "calc(50% - 400px)",
    reverse: true,
  },
  { name: "bga-circle", duration: 40, origin: "calc(50% + 400px)" },
  { name: "bga-horizontal", duration: 40, origin: "calc(50% - 200px)" },
  {
    name: "bga-circle",
    duration: 20,
    origin: "calc(50% - 800px) calc(50% + 800px)",
  },
];

export function BackgroundGradientAnimation({
  children,
  className,
  style,
  from = "rgb(108 0 162)",
  to = "rgb(0 17 82)",
  colors = [
    "rgb(18 113 255)",
    "rgb(221 74 255)",
    "rgb(100 220 255)",
    "rgb(200 50 50)",
    "rgb(180 180 50)",
  ],
  pointerColor = "rgb(140 100 255)",
  size = 80,
  interactive = true,
  blendMode = "hard-light",
}: BackgroundGradientAnimationProps) {
  const reduced = useReducedMotion();
  const pointerRef = useRef<HTMLDivElement>(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const raf = useRef(0);
  const follow = interactive && !reduced;

  useEffect(
    () => () => {
      if (raf.current && typeof cancelAnimationFrame === "function")
        cancelAnimationFrame(raf.current);
    },
    [],
  );

  // 目標に十分近づいたら止める（動いていないときは rAF を回さない）
  const step = () => {
    raf.current = 0;
    const el = pointerRef.current;
    if (!el) return;
    current.current = {
      x: easeToward(current.current.x, target.current.x),
      y: easeToward(current.current.y, target.current.y),
    };
    el.style.transform = `translate(${Math.round(current.current.x)}px, ${Math.round(current.current.y)}px)`;
    if (
      Math.abs(current.current.x - target.current.x) +
        Math.abs(current.current.y - target.current.y) >
      0.5
    )
      raf.current = requestAnimationFrame(step);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!follow || typeof requestAnimationFrame !== "function") return;
    const r = e.currentTarget.getBoundingClientRect();
    target.current = {
      x: e.clientX - r.left - r.width / 2,
      y: e.clientY - r.top - r.height / 2,
    };
    if (!raf.current) raf.current = requestAnimationFrame(step);
  };

  const orb = (color: string, extra: CSSProperties, key: string | number) => (
    <div
      key={key}
      data-gradient-orb=""
      className="absolute rounded-full"
      style={{
        width: `${size}%`,
        height: `${size}%`,
        top: `calc(50% - ${size / 2}%)`,
        left: `calc(50% - ${size / 2}%)`,
        background: `radial-gradient(circle at center, ${color} 0, transparent 50%)`,
        mixBlendMode: blendMode,
        ...extra,
      }}
    />
  );

  const layer = (
    <div
      className="absolute inset-0"
      style={{ backgroundImage: `linear-gradient(40deg, ${from}, ${to})` }}
    >
      <style>{`@keyframes bga-vertical{0%{transform:translateY(-50%)}50%{transform:translateY(50%)}100%{transform:translateY(-50%)}}@keyframes bga-circle{0%{transform:rotate(0deg)}50%{transform:rotate(180deg)}100%{transform:rotate(360deg)}}@keyframes bga-horizontal{0%{transform:translateX(-50%) translateY(-10%)}50%{transform:translateX(50%) translateY(10%)}100%{transform:translateX(-50%) translateY(-10%)}}`}</style>
      <div className="absolute inset-0" style={{ filter: "blur(40px)" }}>
        {colors.slice(0, ORBITS.length).map((c, i) =>
          orb(
            c,
            {
              transformOrigin: ORBITS[i].origin,
              opacity: i === 4 ? 0.7 : 1,
              animationName: reduced ? undefined : ORBITS[i].name,
              animationDuration: `${ORBITS[i].duration}s`,
              animationTimingFunction: "ease",
              animationIterationCount: "infinite",
              animationDirection: ORBITS[i].reverse ? "reverse" : "normal",
            },
            i,
          ),
        )}
        {follow && (
          <div
            ref={pointerRef}
            data-gradient-pointer=""
            className="absolute inset-0"
            style={{ opacity: 0.7 }}
          >
            {orb(pointerColor, {}, "p")}
          </div>
        )}
      </div>
    </div>
  );
  const motion = reduced ? "reduce" : "full";
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={motion}
        onPointerMove={onPointerMove}
        className={cx(
          "absolute inset-0 overflow-hidden",
          !follow && "pointer-events-none",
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
      onPointerMove={onPointerMove}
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

/* ------------------------------ BackgroundGradient ------------------------------ */

export interface BackgroundGradientProps {
  children: ReactNode;
  className?: string;
  /** 中身（カード）側に付けるクラス */
  containerClassName?: string;
  colors?: string[];
  /** 縁の太さ（px） */
  borderWidth?: number;
  /** 角丸（px） */
  radius?: number;
  animate?: boolean;
  duration?: number;
}

/** 4 色の放射グラデーションを四隅に置いた大きな面 */
export const cornerGradient = (colors: string[]) => {
  const c =
    colors.length >= 4
      ? colors
      : [...colors, ...colors, ...colors, ...colors].slice(0, 4);
  return `radial-gradient(circle farthest-side at 0 100%, ${c[0]}, transparent), radial-gradient(circle farthest-side at 100% 0, ${c[1]}, transparent), radial-gradient(circle farthest-side at 100% 100%, ${c[2]}, transparent), radial-gradient(circle farthest-side at 0 0, ${c[3]}, ${c[3]})`;
};

export function BackgroundGradient({
  children,
  className,
  containerClassName,
  colors = ["#00ccb1", "#7b61ff", "#ffc414", "#1ca0fb"],
  borderWidth = 4,
  radius = 24,
  animate = true,
  duration = 5,
}: BackgroundGradientProps) {
  const reduced = useReducedMotion();
  const moving = animate && !reduced;
  const layerStyle: CSSProperties = {
    borderRadius: radius,
    backgroundImage: cornerGradient(colors),
    backgroundSize: moving ? "400% 400%" : undefined,
    animationName: moving ? "bg-gradient-spin" : undefined,
    animationDuration: `${duration}s`,
    animationTimingFunction: "ease",
    animationIterationCount: "infinite",
    animationDirection: "alternate",
  };
  return (
    <div
      data-motion={reduced ? "reduce" : "full"}
      className={cx("group relative", className)}
      style={{ padding: borderWidth }}
    >
      <style>{`@keyframes bg-gradient-spin{0%{background-position:0 50%}50%{background-position:100% 50%}100%{background-position:0 50%}}`}</style>
      <div
        aria-hidden
        data-gradient-glow=""
        className="pointer-events-none absolute inset-0 opacity-60 blur-xl transition-opacity duration-500 group-hover:opacity-100"
        style={layerStyle}
      />
      <div
        aria-hidden
        data-gradient-border=""
        className="pointer-events-none absolute inset-0"
        style={layerStyle}
      />
      <div
        className={cx("relative", containerClassName)}
        style={{ borderRadius: Math.max(0, radius - borderWidth) }}
      >
        {children}
      </div>
    </div>
  );
}
