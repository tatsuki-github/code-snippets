/**
 * SpotlightCard — カーソル位置に光が出る・縁がネオンに光るカード 3 種（MagicCard / CardSpotlight / NeonGradientCard）
 *
 * 設計参考: Magic UI Magic Card, Magic UI Neon Gradient Card, Aceternity UI Card Spotlight
 * - 光はカーソル位置を CSS 変数（--spot-x / --spot-y）で渡した radial-gradient。aria-hidden の重ね要素で、中身より下に敷く
 * - 中のリンクやボタンにキーボードフォーカスが入ったら（:focus-within）、中央に光を出してホバーと同じく分かるようにする
 * - 光が出ていなくても文字のコントラストは変わらない（タッチ端末でもそのまま読める）
 * - 位置の更新は再描画せず style.setProperty だけで行う。ネオンの縁の流れは prefers-reduced-motion で止める
 */

import {
  CSSProperties,
  HTMLAttributes,
  PointerEvent,
  ReactNode,
  useRef,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** ポインター位置を要素内の座標（px）にし、要素の外に出た分は端に寄せる */
export function spotlightPosition(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number,
  clientY: number,
) {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
  return {
    x: clamp(clientX - rect.left, rect.width),
    y: clamp(clientY - rect.top, rect.height),
  };
}

function useSpot<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const move = (e: PointerEvent<T>) => {
    const p = spotlightPosition(
      e.currentTarget.getBoundingClientRect(),
      e.clientX,
      e.clientY,
    );
    e.currentTarget.style.setProperty("--spot-x", `${p.x}px`);
    e.currentTarget.style.setProperty("--spot-y", `${p.y}px`);
  };
  const center = () => {
    ref.current?.style.setProperty("--spot-x", "50%");
    ref.current?.style.setProperty("--spot-y", "50%");
  };
  return { ref, move, center };
}

const initialVars = {
  ["--spot-x" as string]: "50%",
  ["--spot-y" as string]: "50%",
} as CSSProperties;

export interface MagicCardProps extends HTMLAttributes<HTMLDivElement> {
  /** 光の円の半径（px） */
  gradientSize?: number;
  gradientColor?: string;
  /** 縁に出る光の色 */
  borderFrom?: string;
  borderTo?: string;
  children?: ReactNode;
}

/** カーソル位置に光の円が出て、縁もその周りだけ色づくカード */
export function MagicCard({
  gradientSize = 180,
  gradientColor = "rgba(148,163,184,.25)",
  borderFrom = "#a855f7",
  borderTo = "#ec4899",
  className,
  style,
  onPointerMove,
  onFocus,
  children,
  ...rest
}: MagicCardProps) {
  const { ref, move, center } = useSpot<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={cx(
        "group relative overflow-hidden rounded-xl bg-slate-200 p-px",
        className,
      )}
      style={{ ...initialVars, ...style }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        move(e);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        if (e.target !== e.currentTarget) center();
      }}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none"
        style={{
          background: `radial-gradient(${gradientSize}px circle at var(--spot-x) var(--spot-y), ${borderFrom}, ${borderTo}, transparent 100%)`,
        }}
      />
      <div className="relative h-full rounded-[11px] bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none"
          style={{
            background: `radial-gradient(${gradientSize}px circle at var(--spot-x) var(--spot-y), ${gradientColor}, transparent 100%)`,
          }}
        />
        <div className="relative p-5">{children}</div>
      </div>
    </div>
  );
}

export interface CardSpotlightProps extends HTMLAttributes<HTMLDivElement> {
  radius?: number;
  color?: string;
  children?: ReactNode;
}

/** 暗いカードに、カーソルを中心とした大きな放射グラデーションと点の模様が浮かぶ */
export function CardSpotlight({
  radius = 320,
  color = "rgba(56,189,248,.22)",
  className,
  style,
  onPointerMove,
  onFocus,
  children,
  ...rest
}: CardSpotlightProps) {
  const { ref, move, center } = useSpot<HTMLDivElement>();
  const reveal =
    "pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none";
  return (
    <div
      ref={ref}
      className={cx(
        "group relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950 p-6 text-slate-100",
        className,
      )}
      style={{ ...initialVars, ...style }}
      onPointerMove={(e) => {
        onPointerMove?.(e);
        move(e);
      }}
      onFocus={(e) => {
        onFocus?.(e);
        if (e.target !== e.currentTarget) center();
      }}
      {...rest}
    >
      <div
        aria-hidden="true"
        className={reveal}
        style={{
          background: `radial-gradient(${radius}px circle at var(--spot-x) var(--spot-y), ${color}, transparent 70%)`,
        }}
      />
      <div
        aria-hidden="true"
        className={reveal}
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,.18) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
          WebkitMaskImage: `radial-gradient(${radius * 0.6}px circle at var(--spot-x) var(--spot-y), #000, transparent)`,
          maskImage: `radial-gradient(${radius * 0.6}px circle at var(--spot-x) var(--spot-y), #000, transparent)`,
        }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}

export interface NeonGradientCardProps extends HTMLAttributes<HTMLDivElement> {
  neonColors?: { first: string; second: string };
  borderSize?: number;
  borderRadius?: number;
  children?: ReactNode;
}

/** ネオンのように光る縁（とにじんだ外光）が流れるカード */
export function NeonGradientCard({
  neonColors = { first: "#ff00aa", second: "#00ffd5" },
  borderSize = 2,
  borderRadius = 16,
  className,
  style,
  children,
  ...rest
}: NeonGradientCardProps) {
  const gradient = `linear-gradient(0deg, ${neonColors.first}, ${neonColors.second}, ${neonColors.first})`;
  const flow: CSSProperties = {
    backgroundImage: gradient,
    backgroundSize: "100% 200%",
    animation: "neon-flow 4s linear infinite alternate",
  };
  return (
    <div
      className={cx("relative", className)}
      style={{ borderRadius, padding: borderSize, ...style }}
      {...rest}
    >
      <style>{`@keyframes neon-flow{to{background-position:0% 100%}}@media (prefers-reduced-motion: reduce){[data-neon-fx]{animation:none!important}}`}</style>
      <div
        aria-hidden="true"
        data-neon-fx=""
        className="pointer-events-none absolute inset-0 rounded-[inherit]"
        style={flow}
      />
      <div
        aria-hidden="true"
        data-neon-fx=""
        className="pointer-events-none absolute inset-0 -z-10 rounded-[inherit] opacity-70 blur-xl"
        style={flow}
      />
      <div
        className="relative h-full bg-white p-6 text-slate-900"
        style={{ borderRadius: Math.max(0, borderRadius - borderSize) }}
      >
        {children}
      </div>
    </div>
  );
}
