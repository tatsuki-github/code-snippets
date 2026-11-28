/**
 * BackgroundBeams — 光の線の背景（曲線を光が流れる・上から落ちた光が床で弾ける・波打つ線が描かれては消える）
 *
 * 設計参考: Aceternity Background Beams, Aceternity Background Beams With Collision, Aceternity Background Lines
 * - BackgroundBeams は曲線を beamPaths で生成し、うち数本に pathLength="1" の破線を流して光らせる（長さを測らない）
 * - BeamsWithCollision は光の筋を CSS で落とし、1 回落ち切るたび（animationiteration）に床の位置で粒を弾けさせる
 * - BackgroundLines は sin 波の線（wavePath）を時間差で描いては消す。線の色は colors で 1 本ずつ変えられる
 * - prefers-reduced-motion では流れ・落下・描画のアニメーションをやめ、静止した線だけを表示する
 * - 装飾なので aria-hidden・pointer-events-none。子要素ありなら中身を上に重ねる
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

/* ------------------------------ BackgroundBeams ------------------------------ */

/** 左上から右下へ流れる曲線群（viewBox 0 0 696 316） */
export function beamPaths(count: number) {
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const o = i * 7;
    return `M${-380 + o} ${-189 - o * 1.1}C${-380 + o} ${-189 - o * 1.1} ${-312 + o} ${216 - o * 1.1} ${152 + o} ${343 - o * 1.1}C${616 + o} ${470 - o * 1.1} ${684 + o} ${875 - o * 1.1} ${684 + o} ${875 - o * 1.1}`;
  });
}

export interface BackgroundBeamsProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 曲線の本数 */
  count?: number;
  /** 光を流す曲線の本数 */
  lit?: number;
  lineColor?: string;
  /** 光の色（先頭 → 末尾） */
  colors?: [string, string, string];
  seed?: number;
}

export function BackgroundBeams({
  children,
  className,
  style,
  count = 40,
  lit = 12,
  lineColor = "rgb(148 163 184 / 0.12)",
  colors = ["#18CCFC", "#6344F5", "#AE48FF"],
  seed = 4,
}: BackgroundBeamsProps) {
  const reduced = useReducedMotion();
  const paths = beamPaths(count);
  const rand = seededRandom(seed);
  const litIndexes = Array.from({ length: Math.min(lit, count) }, () =>
    Math.floor(rand() * count),
  );
  const timings = litIndexes.map(() => ({
    duration: +(8 + rand() * 10).toFixed(2),
    delay: +(-rand() * 10).toFixed(2),
  }));
  const gid = `beams-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const layer = (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 696 316"
      fill="none"
      preserveAspectRatio="xMidYMid slice"
    >
      <style>{`@keyframes beams-flow{from{stroke-dashoffset:1}to{stroke-dashoffset:-0.2}}`}</style>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={colors[0]} stopOpacity="0" />
          <stop offset="0.3" stopColor={colors[0]} />
          <stop offset="0.6" stopColor={colors[1]} />
          <stop offset="1" stopColor={colors[2]} stopOpacity="0" />
        </linearGradient>
      </defs>
      {paths.map((d, i) => (
        <path key={i} d={d} stroke={lineColor} strokeWidth="0.5" />
      ))}
      {!reduced &&
        litIndexes.map((pi, i) => (
          <path
            key={`lit-${i}`}
            data-beam=""
            d={paths[pi]}
            pathLength={1}
            stroke={`url(#${gid})`}
            strokeWidth="0.8"
            strokeLinecap="round"
            strokeDasharray="0.2 1"
            style={{
              animationName: "beams-flow",
              animationDuration: `${timings[i].duration}s`,
              animationDelay: `${timings[i].delay}s`,
              animationTimingFunction: "linear",
              animationIterationCount: "infinite",
            }}
          />
        ))}
    </svg>
  );
  return (
    <Shell reduced={reduced} className={className} style={style} layer={layer}>
      {children}
    </Shell>
  );
}

/* ------------------------------ BeamsWithCollision ------------------------------ */

/** 落ちる光の筋の配置（左端からの %・落ちる秒数・遅れ・長さ px） */
export function beamSchedule(count: number, seed = 9) {
  const rand = seededRandom(seed);
  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    left: +(
      ((i + 0.5) / Math.max(1, count)) * 100 +
      (rand() - 0.5) * 6
    ).toFixed(2),
    duration: +(3 + rand() * 6).toFixed(2),
    delay: +(rand() * 4).toFixed(2),
    length: Math.round(40 + rand() * 60),
  }));
}

/** 弾けた粒の飛ぶ向き（px） */
export function explosionParticles(n: number, rand: () => number) {
  return Array.from({ length: Math.max(0, n) }, () => ({
    dx: Math.round((rand() - 0.5) * 80),
    dy: Math.round(-rand() * 50 - 10),
  }));
}

export interface BeamsWithCollisionProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  count?: number;
  /** 光の色（上 → 下） */
  from?: string;
  to?: string;
  /** 弾けた粒の色 */
  sparkColor?: string;
  /** 床の線の色 */
  floorColor?: string;
  seed?: number;
}

export function BeamsWithCollision({
  children,
  className,
  style,
  count = 7,
  from = "rgb(99 102 241)",
  to = "rgb(168 85 247)",
  sparkColor = "rgb(129 140 248)",
  floorColor = "rgb(148 163 184 / 0.4)",
  seed = 9,
}: BeamsWithCollisionProps) {
  const reduced = useReducedMotion();
  const [bursts, setBursts] = useState<
    { id: number; left: number; parts: { dx: number; dy: number }[] }[]
  >([]);
  const seq = useRef(0);
  const rand = useRef(seededRandom(seed + 1));
  const beams = beamSchedule(count, seed);

  const burst = (left: number) =>
    setBursts((b) => [
      ...b.slice(-6),
      { id: ++seq.current, left, parts: explosionParticles(12, rand.current) },
    ]);
  const done = (id: number) => setBursts((b) => b.filter((x) => x.id !== id));

  // 落下距離を枠の高さに合わせるため、コンテナクエリの単位（cqh）を使う
  const layer = (
    <div className="absolute inset-0" style={{ containerType: "size" }}>
      <style>{`@keyframes bwc-fall{from{transform:translateY(-120px)}to{transform:translateY(var(--bwc-h))}}@keyframes bwc-spark{from{transform:translate(0,0);opacity:1}to{transform:translate(var(--dx),var(--dy));opacity:0}}@keyframes bwc-flash{from{opacity:1;transform:translateX(-50%) scaleX(1)}to{opacity:0;transform:translateX(-50%) scaleX(2)}}`}</style>
      {!reduced &&
        beams.map((b, i) => (
          <span
            key={i}
            data-falling-beam=""
            className="absolute top-0 w-px rounded-full"
            style={
              {
                "--bwc-h": "calc(100cqh - 2px)",
                left: `${b.left}%`,
                height: b.length,
                marginTop: -b.length,
                background: `linear-gradient(to bottom, transparent, ${from}, ${to})`,
                animationName: "bwc-fall",
                animationDuration: `${b.duration}s`,
                animationDelay: `${b.delay}s`,
                animationTimingFunction: "linear",
                animationIterationCount: "infinite",
              } as CSSProperties
            }
            onAnimationIteration={() => burst(b.left)}
          />
        ))}
      {bursts.map((b) => (
        <span
          key={b.id}
          data-burst=""
          className="absolute bottom-0"
          style={{ left: `${b.left}%` }}
        >
          <span
            className="absolute bottom-0 h-1 w-10 rounded-full blur-sm"
            style={{
              background: `linear-gradient(to right, transparent, ${sparkColor}, transparent)`,
              animation: "bwc-flash 1.2s ease-out forwards",
            }}
            onAnimationEnd={() => done(b.id)}
          />
          {b.parts.map((p, i) => (
            <span
              key={i}
              className="absolute bottom-0 h-1 w-1 rounded-full"
              style={
                {
                  "--dx": `${p.dx}px`,
                  "--dy": `${p.dy}px`,
                  background: sparkColor,
                  animation: "bwc-spark 1s ease-out forwards",
                } as CSSProperties
              }
            />
          ))}
        </span>
      ))}
      <div
        className="absolute inset-x-0 bottom-0 h-px"
        style={{ background: floorColor, boxShadow: `0 0 12px ${floorColor}` }}
      />
    </div>
  );
  return (
    <Shell reduced={reduced} className={className} style={style} layer={layer}>
      {children}
    </Shell>
  );
}

/* ------------------------------ BackgroundLines ------------------------------ */

/** sin 波の線（SVG の path） */
export function wavePath(
  width: number,
  y: number,
  amplitude: number,
  waves: number,
  phase = 0,
  segments = 48,
) {
  const pts: string[] = [];
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * width;
    const yy =
      y + amplitude * Math.sin((i / segments) * waves * Math.PI * 2 + phase);
    pts.push(`${i ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`);
  }
  return pts.join(" ");
}

export interface BackgroundLinesProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 線の本数 */
  count?: number;
  /** 線の色（足りなければ繰り返す） */
  colors?: string[];
  /** 1 回描いて消すまでの秒数 */
  duration?: number;
  strokeWidth?: number;
}

export function BackgroundLines({
  children,
  className,
  style,
  count = 12,
  colors = [
    "#46A5CA",
    "#8C2F2F",
    "#4FAE4D",
    "#D6590C",
    "#811010",
    "#247AFB",
    "#A534A0",
    "#A8A438",
    "#D6590C",
    "#46A29C",
    "#670F6D",
    "#D7C200",
  ],
  duration = 10,
  strokeWidth = 2,
}: BackgroundLinesProps) {
  const reduced = useReducedMotion();
  const W = 1440;
  const H = 900;
  const layer = (
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox={`0 0 ${W} ${H}`}
      fill="none"
      preserveAspectRatio="none"
    >
      <style>{`@keyframes bg-lines-draw{0%{stroke-dashoffset:1}50%{stroke-dashoffset:0}100%{stroke-dashoffset:-1}}`}</style>
      {Array.from({ length: Math.max(0, count) }, (_, i) => (
        <path
          key={i}
          data-wave-line=""
          d={wavePath(
            W,
            (H / (count + 1)) * (i + 1),
            40 + (i % 4) * 20,
            1.5 + (i % 3) * 0.5,
            i * 0.7,
          )}
          pathLength={1}
          stroke={colors.length ? colors[i % colors.length] : "currentColor"}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeOpacity={reduced ? 0.35 : 0.8}
          strokeDasharray={reduced ? undefined : "1 1"}
          style={
            reduced
              ? undefined
              : {
                  animationName: "bg-lines-draw",
                  animationDuration: `${duration}s`,
                  animationDelay: `${((i * duration) / Math.max(1, count)).toFixed(2)}s`,
                  animationTimingFunction: "linear",
                  animationIterationCount: "infinite",
                  strokeDashoffset: 1,
                }
          }
        />
      ))}
    </svg>
  );
  return (
    <Shell reduced={reduced} className={className} style={style} layer={layer}>
      {children}
    </Shell>
  );
}
