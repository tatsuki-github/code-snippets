/**
 * BlurFade — 表示範囲に入ったら、ぼかしから浮かび上がるように現れるラッパー
 *
 * 設計参考: Magic UI Blur Fade
 * - IntersectionObserver で画面に入ったかを見る（once なら 1 度きり）。IO が無い環境ではすぐ表示する
 * - 見た目は純粋関数 blurFadeStyle が返す（opacity・filter: blur・translateY と transition）
 * - delay を少しずつずらして並べると、順番に現れる（例: i * 0.08 秒）。inView=false なら描画直後に始める
 * - prefers-reduced-motion では最初から表示し、ぼかし・移動・遷移を付けない
 */

import {
  CSSProperties,
  ElementType,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

export interface BlurFadeOptions {
  /** 秒 */
  delay?: number;
  /** 秒 */
  duration?: number;
  blur?: number;
  yOffset?: number;
}

/** 表示前後のスタイル */
export function blurFadeStyle(
  visible: boolean,
  { delay = 0, duration = 0.4, blur = 6, yOffset = 8 }: BlurFadeOptions = {},
  reduced = false,
): CSSProperties {
  if (reduced) return {};
  return {
    opacity: visible ? 1 : 0,
    filter: visible ? "blur(0px)" : `blur(${blur}px)`,
    transform: visible ? "translateY(0)" : `translateY(${yOffset}px)`,
    transition: `opacity ${duration}s ease-out ${delay}s, filter ${duration}s ease-out ${delay}s, transform ${duration}s ease-out ${delay}s`,
    willChange: visible ? undefined : "opacity, filter, transform",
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
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

interface BlurFadeProps extends BlurFadeOptions {
  children: ReactNode;
  /** true: 画面に入ったら / false: 描画したらすぐ */
  inView?: boolean;
  once?: boolean;
  /** 画面に入ったとみなす余白 */
  rootMargin?: string;
  as?: ElementType;
  className?: string;
}

export function BlurFade({
  children,
  inView = true,
  once = true,
  rootMargin = "-40px",
  as: Tag = "div",
  className = "",
  ...opts
}: BlurFadeProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!inView || typeof IntersectionObserver === "undefined" || !el) {
      // 次のフレームで表示して遷移を効かせる
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setVisible(true);
            if (once) io.disconnect();
          } else if (!once) setVisible(false);
        }
      },
      { rootMargin },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView, once, rootMargin]);

  return (
    <Tag
      ref={ref}
      data-visible={visible || reduced}
      className={className}
      style={blurFadeStyle(visible, opts, reduced)}
    >
      {children}
    </Tag>
  );
}
