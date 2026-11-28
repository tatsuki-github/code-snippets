/**
 * ShimmerButton — 光や色が流れる装飾付きのボタン 4 種（ShimmerButton / ShinyButton / RainbowButton / PulsatingButton）
 *
 * 設計参考: Magic UI Shimmer Button, Magic UI Shiny Button, Magic UI Rainbow Button, Magic UI Pulsating Button
 * - どれも本物の <button>（type の既定は "button"）。disabled・フォーカスリング（focus-visible）を備える
 * - 光・虹・脈打つ輪は aria-hidden の重ね要素で描き、ボタンの名前や読み上げには混ぜない
 * - アニメーションは部品内の @keyframes（接頭辞 sbtn-）だけで動かし、JS のタイマーを使わない
 * - prefers-reduced-motion: reduce では流れ・回転・脈動を止め、静止した縁取りだけを残す
 */

import { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 秒数を CSS の時間に（0 以下・不正値は既定値） */
export const cssSeconds = (sec: number | undefined, fallback: number) =>
  `${typeof sec === "number" && Number.isFinite(sec) && sec > 0 ? sec : fallback}s`;

/** 色の配列から、端と端が同じ色でつながる（ループしても継ぎ目が出ない）横向きグラデーションを作る */
export function loopGradient(colors: string[], angle = 90): string {
  const list = colors.length
    ? colors
    : ["#ff0080", "#7928ca", "#0070f3", "#00dfd8"];
  const stops = [...list, list[0]];
  return `linear-gradient(${angle}deg, ${stops.join(", ")})`;
}

const keyframes = `@keyframes sbtn-spin{to{transform:translate(-50%,-50%) rotate(360deg)}}@keyframes sbtn-sweep{0%{transform:translateX(-120%)}60%,100%{transform:translateX(120%)}}@keyframes sbtn-flow{to{background-position:200% 50%}}@keyframes sbtn-pulse{0%{transform:scale(1);opacity:.6}100%{transform:scale(1.35);opacity:0}}@media (prefers-reduced-motion: reduce){[data-sbtn-fx]{animation:none!important}[data-sbtn-fx="sweep"]{display:none}}`;

const base =
  "relative inline-flex select-none items-center justify-center gap-2 overflow-hidden font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-sky-500 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0";

type BaseProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children?: ReactNode;
};

export interface ShimmerButtonProps extends BaseProps {
  /** 縁を回る光の色 */
  shimmerColor?: string;
  /** 本体の背景 */
  background?: string;
  /** 1 周の秒数 */
  duration?: number;
}

/** 縁を光が回り続けるボタン */
export function ShimmerButton({
  shimmerColor = "#ffffff",
  background = "#0f172a",
  duration = 3,
  type = "button",
  className,
  style,
  children,
  ...rest
}: ShimmerButtonProps) {
  return (
    <>
      <style>{keyframes}</style>
      <button
        type={type}
        className={cx(base, "rounded-full px-6 py-3 text-white", className)}
        style={{ background, ...style }}
        {...rest}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
        >
          <span
            data-sbtn-fx="spin"
            className="absolute left-1/2 top-1/2 aspect-square w-[300%]"
            style={{
              background: `conic-gradient(from 0deg, transparent 0 300deg, ${shimmerColor} 340deg, transparent 360deg)`,
              transform: "translate(-50%,-50%)",
              animation: `sbtn-spin ${cssSeconds(duration, 3)} linear infinite`,
            }}
          />
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2px] rounded-[inherit]"
          style={{ background }}
        />
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </button>
    </>
  );
}

export interface ShinyButtonProps extends BaseProps {
  duration?: number;
}

/** 光の帯が一定間隔で横切るボタン */
export function ShinyButton({
  duration = 2.5,
  type = "button",
  className,
  children,
  ...rest
}: ShinyButtonProps) {
  return (
    <>
      <style>{keyframes}</style>
      <button
        type={type}
        className={cx(
          base,
          "rounded-lg border border-slate-300 bg-white px-6 py-2.5 text-slate-800 shadow-sm hover:bg-slate-50",
          className,
        )}
        {...rest}
      >
        <span
          aria-hidden="true"
          data-sbtn-fx="sweep"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(110deg, transparent 35%, rgba(255,255,255,.9) 50%, transparent 65%)",
            mixBlendMode: "overlay",
            animation: `sbtn-sweep ${cssSeconds(duration, 2.5)} ease-in-out infinite`,
          }}
        />
        <span
          aria-hidden="true"
          data-sbtn-fx="sweep"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(110deg, transparent 42%, rgba(56,189,248,.25) 50%, transparent 58%)",
            animation: `sbtn-sweep ${cssSeconds(duration, 2.5)} ease-in-out infinite`,
          }}
        />
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </button>
    </>
  );
}

export interface RainbowButtonProps extends BaseProps {
  colors?: string[];
  duration?: number;
}

/** 虹色の縁（と足元の光）が流れ続けるボタン */
export function RainbowButton({
  colors = ["#ff4d6d", "#ffb703", "#3ddc97", "#4cc9f0", "#b5179e"],
  duration = 3,
  type = "button",
  className,
  children,
  ...rest
}: RainbowButtonProps) {
  const gradient = loopGradient(colors);
  const flow: CSSProperties = {
    backgroundImage: gradient,
    backgroundSize: "200% 100%",
    animation: `sbtn-flow ${cssSeconds(duration, 3)} linear infinite`,
  };
  return (
    <>
      <style>{keyframes}</style>
      <button
        type={type}
        className={cx(
          base,
          "overflow-visible rounded-xl px-6 py-3 text-white",
          className,
        )}
        {...rest}
      >
        <span
          aria-hidden="true"
          data-sbtn-fx="flow"
          className="pointer-events-none absolute -bottom-1 left-[10%] h-3 w-4/5 rounded-full opacity-70 blur-md"
          style={flow}
        />
        <span
          aria-hidden="true"
          data-sbtn-fx="flow"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={flow}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2px] rounded-[10px] bg-slate-900"
        />
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </button>
    </>
  );
}

export interface PulsatingButtonProps extends BaseProps {
  pulseColor?: string;
  duration?: number;
}

/** 外側に輪が脈打って広がるボタン（「今すぐ」など目を引きたい操作に） */
export function PulsatingButton({
  pulseColor = "#6366f1",
  duration = 1.5,
  type = "button",
  className,
  style,
  children,
  ...rest
}: PulsatingButtonProps) {
  return (
    <>
      <style>{keyframes}</style>
      <button
        type={type}
        className={cx(
          base,
          "overflow-visible rounded-lg px-6 py-3 text-white",
          className,
        )}
        style={{ background: pulseColor, ...style }}
        {...rest}
      >
        <span
          aria-hidden="true"
          data-sbtn-fx="pulse"
          className="pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{
            background: pulseColor,
            animation: `sbtn-pulse ${cssSeconds(duration, 1.5)} ease-out infinite`,
          }}
        />
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </button>
    </>
  );
}
