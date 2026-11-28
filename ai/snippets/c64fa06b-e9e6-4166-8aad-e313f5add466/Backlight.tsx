/**
 * Backlight — 画像や動画の後ろに、その色をぼかした光を敷く（Backlight）／要素の周りに脈打つ光輪（Aura）
 *
 * 設計参考: Magic UI Backlight, daisyUI Aura（光輪の表現）
 * - Backlight は SVG フィルター（ぼかし → 彩度上げ → 透明度調整 → 元画像を上に重ねる）を包んだ要素にかける。複製しないので動画も 1 本で済む
 * - フィルター ID は useId から CSS の url() で使える文字だけに整える（sanitizeId）
 * - Aura は色の円錐グラデーションをぼかした層を後ろに置き、ゆっくり回して明滅させる。光の層は aria-hidden
 * - prefers-reduced-motion では Aura の回転・明滅を止め、静止した光にする
 */

import { CSSProperties, ReactNode, useEffect, useId, useState } from "react";

/** useId の値を url(#…) で使える ID にする */
export function sanitizeId(raw: string, prefix = "backlight"): string {
  return `${prefix}-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** "#rgb" / "#rrggbb" を rgba() にする（読めなければそのまま返す） */
export function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const h = m[1].length === 3 ? m[1].replace(/./g, (c) => c + c) : m[1];
  const n = parseInt(h, 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** 光が切れないように確保する外側の余白（px） */
export function glowPadding(blur: number): number {
  return Math.ceil(Math.max(0, blur) * 3);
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

export interface BacklightProps {
  children: ReactNode;
  /** ぼかしの強さ（SVG の stdDeviation） */
  blur?: number;
  /** 光の彩度（1 で元のまま） */
  saturation?: number;
  /** 光の濃さ（0〜1） */
  intensity?: number;
  className?: string;
}

export function Backlight({
  children,
  blur = 20,
  saturation = 1.6,
  intensity = 0.85,
  className = "",
}: BacklightProps) {
  const id = sanitizeId(useId());
  return (
    <div
      data-filter={id}
      className={["relative inline-block", className].join(" ")}
      style={{ filter: `url(#${id})` }}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width="0"
        height="0"
        className="absolute"
      >
        <filter
          id={id}
          x="-50%"
          y="-50%"
          width="200%"
          height="200%"
          colorInterpolationFilters="sRGB"
        >
          <feGaussianBlur
            in="SourceGraphic"
            stdDeviation={blur}
            result="blurred"
          />
          <feColorMatrix
            in="blurred"
            type="saturate"
            values={String(saturation)}
            result="saturated"
          />
          <feComponentTransfer in="saturated" result="glow">
            <feFuncA
              type="linear"
              slope={Math.max(0, Math.min(1, intensity))}
            />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode in="glow" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </svg>
      {children}
    </div>
  );
}

export interface AuraProps {
  children: ReactNode;
  /** 光の色（円錐グラデーションで回る） */
  colors?: string[];
  /** 光の広がり（px） */
  spread?: number;
  /** 1 周の秒数 */
  duration?: number;
  /** 角丸（CSS の長さ） */
  radius?: string;
  className?: string;
}

const AURA_CSS =
  "@keyframes aura-spin{to{transform:rotate(360deg)}}" +
  "@keyframes aura-pulse{0%,100%{opacity:.55;transform:scale(.98)}50%{opacity:1;transform:scale(1.03)}}" +
  "@media (prefers-reduced-motion: reduce){[data-aura-layer]{animation:none!important}}";

export function Aura({
  children,
  colors = ["#22d3ee", "#a78bfa", "#f472b6", "#22d3ee"],
  spread = 16,
  duration = 6,
  radius = "1rem",
  className = "",
}: AuraProps) {
  const reduced = useReducedMotion();
  const gradient = `conic-gradient(from 0deg, ${colors.map((c) => hexToRgba(c, 0.9)).join(", ")})`;
  const layer: CSSProperties = {
    inset: -spread / 2,
    borderRadius: radius,
    filter: `blur(${spread}px)`,
  };
  return (
    <div
      data-motion={reduced ? "reduced" : "full"}
      className={["relative isolate inline-block", className].join(" ")}
      style={{ borderRadius: radius }}
    >
      <style>{AURA_CSS}</style>
      <div
        aria-hidden="true"
        data-aura-layer=""
        className="pointer-events-none absolute -z-10 overflow-hidden"
        style={{
          ...layer,
          animation: reduced
            ? undefined
            : `aura-pulse ${duration / 2}s ease-in-out infinite`,
        }}
      >
        <div
          data-aura-layer=""
          className="absolute"
          style={{
            inset: "-50%",
            background: gradient,
            animation: reduced
              ? undefined
              : `aura-spin ${duration}s linear infinite`,
          }}
        />
      </div>
      {children}
    </div>
  );
}
