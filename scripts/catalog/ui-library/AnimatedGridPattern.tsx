/**
 * AnimatedGridPattern — 方眼の升目がランダムな位置でふわっと点いて消えるを繰り返す SVG 背景
 *
 * 設計参考: Magic UI Animated Grid Pattern
 * - 升目は CSS アニメーション（不透明度 0 → max → 0）で光らせ、1 周するたび（animationiteration）に別の升目へ移す
 * - JS のタイマーを持たないのでタブが裏に回ればブラウザが自然に止める。升目の数（numSquares）だけ要素が増える
 * - 大きさは ResizeObserver で測り、列数・行数を出す。乱数はシード付き（seed）で、初回描画がサーバーと一致する
 * - prefers-reduced-motion では升目を固定位置・一定の薄さで表示し、動かさない
 * - 装飾なので aria-hidden・pointer-events-none。子要素ありなら背景として重ねる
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

/** シード付き乱数（mulberry32）。0 以上 1 未満 */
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

/** 幅・高さと升目の大きさから列数・行数 */
export const gridSize = (width: number, height: number, size: number) => ({
  cols: Math.max(1, Math.ceil(width / size)),
  rows: Math.max(1, Math.ceil(height / size)),
});

/** ランダムな升目 [列, 行] */
export const randomCell = (
  cols: number,
  rows: number,
  rand: () => number,
): [number, number] => [Math.floor(rand() * cols), Math.floor(rand() * rows)];

export interface AnimatedGridPatternProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 升目の大きさ（px） */
  size?: number;
  /** 同時に光る升目の数 */
  numSquares?: number;
  /** 1 回の点灯にかける秒数 */
  duration?: number;
  /** 一番明るいときの不透明度 */
  maxOpacity?: number;
  color?: string;
  squareColor?: string;
  seed?: number;
  /** 測れないとき（SSR・初回）の大きさ */
  fallbackSize?: [number, number];
}

export function AnimatedGridPattern({
  children,
  className,
  style,
  size = 40,
  numSquares = 24,
  duration = 4,
  maxOpacity = 0.5,
  color = "rgb(148 163 184 / 0.35)",
  squareColor = "rgb(99 102 241)",
  seed = 7,
  fallbackSize = [800, 400],
}: AnimatedGridPatternProps) {
  const id = `agp-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const reduced = useReducedMotion();
  const svgRef = useRef<SVGSVGElement>(null);
  const randRef = useRef(seededRandom(seed));
  const [dims, setDims] = useState(() =>
    gridSize(fallbackSize[0], fallbackSize[1], size),
  );
  const [cells, setCells] = useState<[number, number][]>(() => {
    const rand = seededRandom(seed);
    const { cols, rows } = gridSize(fallbackSize[0], fallbackSize[1], size);
    return Array.from({ length: numSquares }, () =>
      randomCell(cols, rows, rand),
    );
  });

  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width && r.height) setDims(gridSize(r.width, r.height, size));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [size]);

  // 大きさ・数が変わったら、はみ出した升目を入れ直す
  useEffect(() => {
    setCells((prev) => {
      const next = prev
        .slice(0, numSquares)
        .map((c) =>
          c[0] < dims.cols && c[1] < dims.rows
            ? c
            : randomCell(dims.cols, dims.rows, randRef.current),
        );
      while (next.length < numSquares)
        next.push(randomCell(dims.cols, dims.rows, randRef.current));
      return next;
    });
  }, [dims.cols, dims.rows, numSquares]);

  const move = (i: number) =>
    setCells((prev) =>
      prev.map((c, j) =>
        j === i ? randomCell(dims.cols, dims.rows, randRef.current) : c,
      ),
    );

  const layer = (
    <svg ref={svgRef} className="absolute inset-0 h-full w-full">
      <style>{`@keyframes agp-blink{0%,100%{opacity:0}50%{opacity:var(--agp-max)}}`}</style>
      <defs>
        <pattern
          id={id}
          width={size}
          height={size}
          patternUnits="userSpaceOnUse"
        >
          <path d={`M${size} 0H0V${size}`} fill="none" stroke={color} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
      {cells.map(([c, r], i) => (
        <rect
          // 位置が変わっても同じ要素を使い回す（i 番目の升目）
          key={i}
          data-agp-square=""
          x={c * size + 1}
          y={r * size + 1}
          width={size - 1}
          height={size - 1}
          fill={squareColor}
          onAnimationIteration={() => move(i)}
          style={
            reduced
              ? { opacity: maxOpacity * 0.4 }
              : ({
                  "--agp-max": maxOpacity,
                  opacity: 0,
                  animationName: "agp-blink",
                  animationDuration: `${duration}s`,
                  animationDelay: `${((i / Math.max(1, numSquares)) * duration).toFixed(2)}s`,
                  animationIterationCount: "infinite",
                  animationTimingFunction: "ease-in-out",
                } as CSSProperties)
          }
        />
      ))}
    </svg>
  );

  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={reduced ? "reduce" : "full"}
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
      data-motion={reduced ? "reduce" : "full"}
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
