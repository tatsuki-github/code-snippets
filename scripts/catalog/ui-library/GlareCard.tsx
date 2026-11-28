/**
 * GlareCard — 光の反射で目を引くカード 2 種（GlareCard / GlareHover）
 *
 * 設計参考: Aceternity UI Glare Card, Magic UI Glare Hover
 * - GlareCard: カーソルに合わせて傾き、虹色の反射（色相の帯）と白い照り返しがカーソル位置へ動く（トレカ風）
 * - GlareHover: ホバー（または中へのキーボードフォーカス）で、斜めの反射光が左上から右下へ一度だけ走る
 * - 反射は aria-hidden の重ね要素。mix-blend-mode で重ね、中身の文字は隠さない（タッチ端末ではそのまま読める）
 * - 位置計算は純粋関数 glarePoint。prefers-reduced-motion では傾きと走る光を止める
 */

import {
  CSSProperties,
  HTMLAttributes,
  ReactNode,
  useEffect,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** カーソル位置から、反射の位置（%）と傾き（度）を求める */
export function glarePoint(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
  maxTilt = 10,
) {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const px = rect.width ? clamp01((clientX - rect.left) / rect.width) : 0.5;
  const py = rect.height ? clamp01((clientY - rect.top) / rect.height) : 0.5;
  const r = (v: number) => Math.round(v * 100) / 100 || 0;
  return {
    x: r(px * 100),
    y: r(py * 100),
    rotateX: r((0.5 - py) * 2 * maxTilt),
    rotateY: r((px - 0.5) * 2 * maxTilt),
  };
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

export interface GlareCardProps extends HTMLAttributes<HTMLDivElement> {
  maxTilt?: number;
  children?: ReactNode;
}

/** 傾きと虹色の反射が動くカード（縦長 17:21） */
export function GlareCard({
  maxTilt = 10,
  className,
  style,
  children,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: GlareCardProps) {
  const reduced = useReducedMotion();
  const [g, setG] = useState({ x: 50, y: 50, rotateX: 0, rotateY: 0 });
  const [active, setActive] = useState(false);
  const tilt = active && !reduced;
  return (
    <div style={{ perspective: 700 }} className="inline-block">
      <div
        data-active={active ? "true" : "false"}
        className={cx(
          "relative isolate aspect-[17/21] w-64 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-white transition-transform duration-200 ease-out motion-reduce:transition-none",
          className,
        )}
        style={{
          transform: tilt
            ? `rotateX(${g.rotateX}deg) rotateY(${g.rotateY}deg)`
            : undefined,
          ...style,
        }}
        onPointerMove={(e) => {
          onPointerMove?.(e);
          if (e.pointerType === "touch") return;
          setActive(true);
          setG(
            glarePoint(
              e.currentTarget.getBoundingClientRect(),
              e.clientX,
              e.clientY,
              maxTilt,
            ),
          );
        }}
        onPointerLeave={(e) => {
          onPointerLeave?.(e);
          setActive(false);
          setG({ x: 50, y: 50, rotateX: 0, rotateY: 0 });
        }}
        onFocus={(e) => {
          onFocus?.(e);
          setActive(true);
        }}
        onBlur={(e) => {
          onBlur?.(e);
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setActive(false);
        }}
        {...rest}
      >
        <div className="relative z-0 h-full">{children}</div>
        <div
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-0 z-10 transition-opacity duration-300 motion-reduce:transition-none",
            active ? "opacity-100" : "opacity-0",
          )}
          style={{
            background: `linear-gradient(${115 + (g.x - 50) * 0.6}deg, transparent 20%, rgba(255,0,128,.35) ${g.x * 0.4 + 25}%, rgba(255,214,0,.35) ${g.x * 0.4 + 35}%, rgba(0,255,170,.35) ${g.x * 0.4 + 45}%, rgba(0,153,255,.35) ${g.x * 0.4 + 55}%, transparent 80%)`,
            mixBlendMode: "color-dodge",
          }}
        />
        <div
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-0 z-10 transition-opacity duration-300 motion-reduce:transition-none",
            active ? "opacity-100" : "opacity-0",
          )}
          style={{
            background: `radial-gradient(farthest-corner circle at ${g.x}% ${g.y}%, rgba(255,255,255,.55) 8%, rgba(255,255,255,.12) 25%, transparent 60%)`,
            mixBlendMode: "overlay",
          }}
        />
      </div>
    </div>
  );
}

export interface GlareHoverProps extends HTMLAttributes<HTMLDivElement> {
  glareColor?: string;
  /** 光の帯の不透明度 0〜1 */
  glareOpacity?: number;
  /** 光の角度（度） */
  glareAngle?: number;
  /** 走る時間（ミリ秒） */
  duration?: number;
  children?: ReactNode;
}

/** ホバー・フォーカスで斜めの反射光が一度走る。任意の中身を包む */
export function GlareHover({
  glareColor = "#ffffff",
  glareOpacity = 0.5,
  glareAngle = -45,
  duration = 650,
  className,
  children,
  ...rest
}: GlareHoverProps) {
  const band: CSSProperties = {
    backgroundImage: `linear-gradient(${glareAngle}deg, transparent 60%, ${glareColor} 70%, transparent 80%)`,
    backgroundSize: "250% 250%",
    opacity: glareOpacity,
    transitionDuration: `${duration}ms`,
  };
  return (
    <div className={cx("group relative overflow-hidden", className)} {...rest}>
      {children}
      <div
        aria-hidden="true"
        data-glare-band=""
        className="pointer-events-none absolute inset-0 bg-[position:-100%_-100%] transition-[background-position] ease-out group-hover:bg-[position:100%_100%] group-focus-within:bg-[position:100%_100%] motion-reduce:hidden"
        style={band}
      />
    </div>
  );
}
