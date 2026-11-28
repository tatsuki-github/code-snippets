/**
 * KineticText — ポインタに近い文字ほど太く・大きくなる見出し文字
 *
 * 設計参考: Magic UI Kinetic Text
 * - 各文字の中心とポインタの距離から 0〜1 の重み（半径の外は 0、cos で滑らかに減衰）を計算する（proximityWeights）
 * - 重みは mode で見た目に変える: weight＝font-weight と可変フォントの wght 軸、scale＝transform: scale、auto＝両方（可変フォントが無い環境でも scale で必ず変化が見える）
 * - pointermove は requestAnimationFrame で 1 フレーム 1 回に間引き、離れたら元に戻す。破棄時に rAF を解除する
 * - 分割した文字は aria-hidden、元の文字列を sr-only で 1 回だけ読ませる。prefers-reduced-motion では変化させない
 */

import {
  CSSProperties,
  ElementType,
  PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type SegmenterLike = {
  segment(input: string): Iterable<{ segment: string }>;
};

export function splitGraphemes(text: string): string[] {
  const S = (
    Intl as unknown as {
      Segmenter?: new (
        locale: string,
        options: { granularity: string },
      ) => SegmenterLike;
    }
  ).Segmenter;
  if (typeof S === "function") {
    return Array.from(
      new S("ja", { granularity: "grapheme" }).segment(text),
      (s) => s.segment,
    );
  }
  return Array.from(text);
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

export interface Point {
  x: number;
  y: number;
}

/** 各文字の中心とポインタの距離から重み（0〜1）を出す。pointer が null なら全部 0 */
export function proximityWeights(
  centers: Point[],
  pointer: Point | null,
  radius: number,
): number[] {
  return centers.map((c) => {
    if (!pointer || radius <= 0) return 0;
    const d = Math.hypot(c.x - pointer.x, c.y - pointer.y);
    if (d >= radius) return 0;
    return (
      Math.round(((1 + Math.cos((Math.PI * d) / radius)) / 2) * 1000) / 1000
    );
  });
}

export type KineticMode = "auto" | "weight" | "scale";

/** 重みを文字の見た目に変える */
export function kineticStyle(
  w: number,
  mode: KineticMode,
  opts: { minWeight: number; maxWeight: number; maxScale: number },
): CSSProperties {
  const weight = Math.round(
    opts.minWeight + (opts.maxWeight - opts.minWeight) * w,
  );
  const scale = 1 + (opts.maxScale - 1) * w;
  const style: CSSProperties = {};
  if (mode !== "scale") {
    style.fontWeight = weight;
    style.fontVariationSettings = `'wght' ${weight}`;
  }
  if (mode !== "weight") style.transform = `scale(${scale.toFixed(3)})`;
  return style;
}

export interface KineticTextProps {
  children: string;
  /** 影響が届く距離（px） */
  radius?: number;
  mode?: KineticMode;
  minWeight?: number;
  maxWeight?: number;
  maxScale?: number;
  as?: ElementType;
  className?: string;
}

export function KineticText({
  children,
  radius = 120,
  mode = "auto",
  minWeight = 300,
  maxWeight = 900,
  maxScale = 1.25,
  as: Tag = "span",
  className,
}: KineticTextProps) {
  const chars = splitGraphemes(children);
  const reduced = useReducedMotion();
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const raf = useRef(0);
  const pending = useRef<Point | null>(null);
  const [weights, setWeights] = useState<number[]>([]);

  useEffect(
    () => () => {
      if (raf.current) window.cancelAnimationFrame(raf.current);
    },
    [],
  );

  const update = (p: Point | null) => {
    const centers = refs.current.slice(0, chars.length).map((el) => {
      if (!el)
        return { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY };
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    setWeights(proximityWeights(centers, p, radius));
  };

  const onPointerMove = (e: PointerEvent<Element>) => {
    if (reduced) return;
    pending.current = { x: e.clientX, y: e.clientY };
    if (raf.current || typeof window.requestAnimationFrame !== "function")
      return;
    raf.current = window.requestAnimationFrame(() => {
      raf.current = 0;
      update(pending.current);
    });
  };
  const onPointerLeave = () => {
    pending.current = null;
    if (raf.current) window.cancelAnimationFrame(raf.current);
    raf.current = 0;
    setWeights([]);
  };

  const opts = { minWeight, maxWeight, maxScale };
  return (
    <Tag
      className={cx("inline-block", className)}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {chars.map((ch, i) => (
          <span
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            data-weight={weights[i] ?? 0}
            className="inline-block whitespace-pre"
            style={{
              ...kineticStyle(reduced ? 0 : (weights[i] ?? 0), mode, opts),
              transformOrigin: "50% 80%",
              transition: reduced
                ? undefined
                : "font-weight 120ms ease-out, font-variation-settings 120ms ease-out, transform 120ms ease-out",
            }}
          >
            {ch}
          </span>
        ))}
      </span>
    </Tag>
  );
}
