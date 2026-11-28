/**
 * MorphingText — 単語がにじみながら別の単語へ溶けるように変わる文字
 *
 * 設計参考: Magic UI Morphing Text
 * - 今の単語と次の単語を同じ位置に 2 枚重ね、進み具合 f に応じて片方をぼかしながら消し、もう片方をぼかしから浮かべる（morphStyles）
 * - 親に SVG の feColorMatrix（アルファのしきい値）をかけ、ぼけた輪郭どうしが液体のようにつながって見えるようにする
 * - 進み具合は requestAnimationFrame で経過時間から計算し、変化 → 静止（cooldown）を繰り返す。破棄時に必ず止める
 * - 見た目は aria-hidden、全単語を「、」でつないだ文を sr-only で 1 回だけ読ませる
 * - prefers-reduced-motion では変化させずに最初の単語を静的に表示する
 */

import { CSSProperties, ElementType, useEffect, useId, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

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

export interface LayerStyle {
  /** ぼかしの強さ（px） */
  blur: number;
  opacity: number;
}

const layer = (f: number): LayerStyle => {
  const x = Math.max(0, Math.min(1, f));
  return {
    blur: x === 0 ? 100 : Math.min(8 / x - 8, 100),
    opacity: Math.pow(x, 0.4),
  };
};

/** 進み具合 f（0〜1）での「今の単語」と「次の単語」の見た目 */
export function morphStyles(f: number): {
  current: LayerStyle;
  next: LayerStyle;
} {
  return { current: layer(1 - f), next: layer(f) };
}

const toCss = (s: LayerStyle): CSSProperties => ({
  filter: s.blur > 0 ? `blur(${s.blur.toFixed(2)}px)` : "none",
  opacity: Number(s.opacity.toFixed(3)),
});

export interface MorphingTextProps {
  texts: string[];
  /** 変化にかける秒数 */
  morphTime?: number;
  /** 変化の後に止まっている秒数 */
  cooldownTime?: number;
  as?: ElementType;
  className?: string;
}

export function MorphingText({
  texts,
  morphTime = 1.5,
  cooldownTime = 1,
  as: Tag = "div",
  className,
}: MorphingTextProps) {
  const reduced = useReducedMotion();
  const filterId = `mpt-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [state, setState] = useState({ index: 0, f: 0 });
  const n = texts.length;

  useEffect(() => {
    if (
      reduced ||
      n < 2 ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    )
      return;
    let raf = 0;
    let last = 0;
    let cooldown = cooldownTime;
    let morph = 0;
    let index = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (cooldown > 0) {
        cooldown -= dt;
      } else {
        morph += dt;
        let f = morph / Math.max(0.05, morphTime);
        if (f >= 1) {
          index = (index + 1) % n;
          morph = 0;
          cooldown = cooldownTime;
          f = 0;
        }
        setState({ index, f });
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [reduced, n, morphTime, cooldownTime]);

  const index = n ? state.index % n : 0;
  const styles = morphStyles(reduced ? 0 : state.f);
  const animating = !reduced && n > 1;
  return (
    <Tag className={cx("relative text-center font-bold", className)}>
      <span className="sr-only">{texts.join("、")}</span>
      <span
        aria-hidden="true"
        className="inline-grid"
        style={animating ? { filter: `url(#${filterId})` } : undefined}
      >
        <span
          data-testid="morph-current"
          className="col-start-1 row-start-1 whitespace-nowrap"
          style={animating ? toCss(styles.current) : undefined}
        >
          {texts[index]}
        </span>
        {animating && (
          <span
            data-testid="morph-next"
            className="col-start-1 row-start-1 whitespace-nowrap"
            style={toCss(styles.next)}
          >
            {texts[(index + 1) % n]}
          </span>
        )}
      </span>
      {animating && (
        <svg aria-hidden="true" className="absolute h-0 w-0" focusable="false">
          <defs>
            <filter id={filterId}>
              <feColorMatrix
                in="SourceGraphic"
                type="matrix"
                values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 255 -140"
              />
            </filter>
          </defs>
        </svg>
      )}
    </Tag>
  );
}
