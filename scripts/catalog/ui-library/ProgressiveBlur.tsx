/**
 * ProgressiveBlur — スクロール領域の上下端だけを段階的にぼかす（まだ続きがあることを示す）
 *
 * 設計参考: Magic UI Progressive Blur
 * - 端に backdrop-filter の層を steps 枚重ね、層ごとにマスクの範囲とぼかし量をずらして滑らかに強くする（blurLayers）
 * - 先頭にいるときは上端、末尾にいるときは下端のぼかしを消す（edgeState）。スクロールバーの幅だけ避けて重ねる
 * - スクロール領域は role="region" + tabIndex=0 で、キーボードでもスクロールできる。ぼかし層は aria-hidden
 * - prefers-reduced-motion ではぼかしの出し入れのトランジションを止める
 */

import {
  CSSProperties,
  ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

export interface BlurLayer {
  /** ぼかし量（px） */
  blur: number;
  /** マスクが効き始める位置（%、端から遠い側） */
  from: number;
  /** 完全に効く位置（%） */
  to: number;
}

/** 端に近いほど強くなるぼかし層の一覧（0 番目がいちばん弱い） */
export function blurLayers(steps: number, maxBlur: number): BlurLayer[] {
  const n = Math.max(1, Math.round(steps));
  return Array.from({ length: n }, (_, i) => ({
    blur: Number((maxBlur * Math.pow((i + 1) / n, 2)).toFixed(2)),
    from: Number(((i / n) * 100).toFixed(2)),
    to: Number((((i + 1) / n) * 100).toFixed(2)),
  }));
}

/** スクロール位置から、上下の端にまだ続きがあるか */
export function edgeState(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  threshold = 1,
) {
  return {
    top: scrollTop > threshold,
    bottom: scrollTop + clientHeight < scrollHeight - threshold,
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

export interface ProgressiveBlurProps {
  children: ReactNode;
  /** 領域の高さ（CSS の長さ） */
  height?: string;
  /** ぼかす帯の高さ（px） */
  edgeSize?: number;
  /** 最も強いぼかし（px） */
  maxBlur?: number;
  steps?: number;
  position?: "both" | "top" | "bottom";
  /** 端にいるときもぼかしを出したままにする */
  alwaysShow?: boolean;
  "aria-label"?: string;
  className?: string;
}

function Edge({
  side,
  layers,
  size,
  visible,
  inset,
  reduced,
}: {
  side: "top" | "bottom";
  layers: BlurLayer[];
  size: number;
  visible: boolean;
  inset: number;
  reduced: boolean;
}) {
  // 下端は下へ向かって、上端は上へ向かって強くなる
  const dir = side === "bottom" ? "to bottom" : "to top";
  const style: CSSProperties = {
    height: size,
    right: inset,
    opacity: visible ? 1 : 0,
    transition: reduced ? "none" : "opacity 200ms ease",
    ...(side === "top" ? { top: 0 } : { bottom: 0 }),
  };
  return (
    <div
      aria-hidden="true"
      data-edge={side}
      data-visible={visible || undefined}
      className="pointer-events-none absolute left-0"
      style={style}
    >
      {layers.map((l) => {
        const mask = `linear-gradient(${dir}, rgba(0,0,0,0) ${l.from}%, #000 ${l.to}%)`;
        return (
          <div
            key={l.from}
            className="absolute inset-0"
            style={{
              backdropFilter: `blur(${l.blur}px)`,
              WebkitBackdropFilter: `blur(${l.blur}px)`,
              maskImage: mask,
              WebkitMaskImage: mask,
            }}
          />
        );
      })}
    </div>
  );
}

export function ProgressiveBlur({
  children,
  height = "320px",
  edgeSize = 64,
  maxBlur = 8,
  steps = 5,
  position = "both",
  alwaysShow = false,
  "aria-label": ariaLabel = "スクロール領域",
  className = "",
}: ProgressiveBlurProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ top: false, bottom: false });
  const [scrollbar, setScrollbar] = useState(0);
  const reduced = useReducedMotion();
  const layers = blurLayers(steps, maxBlur);

  const measure = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const next = edgeState(el.scrollTop, el.scrollHeight, el.clientHeight);
    setEdges((prev) =>
      prev.top === next.top && prev.bottom === next.bottom ? prev : next,
    );
    const bar = Math.max(0, el.offsetWidth - el.clientWidth);
    setScrollbar((prev) => (prev === bar ? prev : bar));
  }, []);

  useEffect(() => {
    measure();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [measure]);

  return (
    <div
      data-motion={reduced ? "reduced" : "full"}
      className={["relative", className].join(" ")}
      style={{ height }}
    >
      <div
        ref={scrollRef}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        onScroll={measure}
        className="h-full overflow-y-auto outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        <div>{children}</div>
      </div>
      {position !== "bottom" && (
        <Edge
          side="top"
          layers={layers}
          size={edgeSize}
          visible={alwaysShow || edges.top}
          inset={scrollbar}
          reduced={reduced}
        />
      )}
      {position !== "top" && (
        <Edge
          side="bottom"
          layers={layers}
          size={edgeSize}
          visible={alwaysShow || edges.bottom}
          inset={scrollbar}
          reduced={reduced}
        />
      )}
    </div>
  );
}
