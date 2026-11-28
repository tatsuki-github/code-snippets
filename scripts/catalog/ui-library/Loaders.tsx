/**
 * Loaders — いろいろな形の読み込み表示と、画像が走査線とともに少しずつ現れる生成中表示
 *
 * 設計参考: Aceternity Loaders, Aceternity Image Generation Loader
 * - Loader: dots（はねる点）/ bars（伸び縮みする棒）/ pulse（広がる輪）/ orbit（回る点）/ typing（入力中の 3 点）/ ring（回る輪）
 * - どれも role="status" と sr-only の文言を持ち、動く図形は aria-hidden。keyframes 名は ldr- 接頭辞
 * - ImageGenerationLoader: 進捗 p に応じて上から画像を見せ（clip-path は revealClip）、境目に光る走査線を走らせる
 *   progress を渡せば外から制御、渡さなければ duration かけて自動で 100% まで進める（rAF）
 * - prefers-reduced-motion では図形の動きを止め（形は残す）、画像は最初から全部見せる
 */

import { ReactNode, useEffect, useRef, useState } from "react";

export type LoaderVariant =
  "dots" | "bars" | "pulse" | "orbit" | "typing" | "ring";

const SIZES = { sm: 16, md: 24, lg: 36 } as const;

interface LoaderProps {
  variant?: LoaderVariant;
  size?: keyof typeof SIZES;
  label?: string;
  /** 文言を目に見える形でも出す */
  showLabel?: boolean;
  className?: string;
}

const KEYFRAMES = `@keyframes ldr-bounce{0%,80%,100%{transform:translateY(0);opacity:.5}40%{transform:translateY(-60%);opacity:1}}@keyframes ldr-bar{0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1)}}@keyframes ldr-ping{from{transform:scale(.3);opacity:.9}to{transform:scale(1);opacity:0}}@keyframes ldr-spin{to{transform:rotate(360deg)}}@keyframes ldr-fade{0%,100%{opacity:.25}50%{opacity:1}}[data-ldr] *{animation-iteration-count:infinite}@media (prefers-reduced-motion: reduce){[data-ldr] *{animation:none!important}}`;

export function Loader({
  variant = "dots",
  size = "md",
  label = "読み込み中",
  showLabel = false,
  className = "",
}: LoaderProps) {
  const s = SIZES[size];
  const dot = Math.max(4, Math.round(s / 4));
  let shape: ReactNode;
  switch (variant) {
    case "bars":
      shape = (
        <span className="flex items-center gap-[3px]" style={{ height: s }}>
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="h-full rounded-full bg-current"
              style={{
                width: Math.max(3, s / 7),
                animation: `ldr-bar 900ms ease-in-out ${i * 0.12}s infinite`,
              }}
            />
          ))}
        </span>
      );
      break;
    case "pulse":
      shape = (
        <span className="relative block" style={{ width: s, height: s }}>
          <span
            className="absolute inset-0 rounded-full border-2 border-current"
            style={{ animation: "ldr-ping 1.2s ease-out infinite" }}
          />
          <span
            className="absolute inset-0 rounded-full border-2 border-current"
            style={{ animation: "ldr-ping 1.2s ease-out .6s infinite" }}
          />
          <span className="absolute inset-[35%] rounded-full bg-current" />
        </span>
      );
      break;
    case "orbit":
      shape = (
        <span
          className="relative block"
          style={{
            width: s,
            height: s,
            animation: "ldr-spin 1s linear infinite",
          }}
        >
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="absolute left-1/2 top-0 rounded-full bg-current"
              style={{
                width: dot,
                height: dot,
                marginLeft: -dot / 2,
                transformOrigin: `50% ${s / 2}px`,
                transform: `rotate(${i * 120}deg)`,
                opacity: 1 - i * 0.3,
              }}
            />
          ))}
        </span>
      );
      break;
    case "typing":
      shape = (
        <span className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-2">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="rounded-full bg-slate-500"
              style={{
                width: dot,
                height: dot,
                animation: `ldr-fade 1.2s ease-in-out ${i * 0.2}s infinite`,
              }}
            />
          ))}
        </span>
      );
      break;
    case "ring":
      shape = (
        <span
          className="block rounded-full border-[3px] border-current border-r-transparent"
          style={{
            width: s,
            height: s,
            animation: "ldr-spin 800ms linear infinite",
          }}
        />
      );
      break;
    default:
      shape = (
        <span className="flex items-end gap-1" style={{ height: s }}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="rounded-full bg-current"
              style={{
                width: dot,
                height: dot,
                animation: `ldr-bounce 1s ease-in-out ${i * 0.15}s infinite`,
              }}
            />
          ))}
        </span>
      );
  }
  return (
    <span
      role="status"
      data-variant={variant}
      className={[
        "inline-flex items-center gap-2 text-slate-700",
        className,
      ].join(" ")}
    >
      <style>{KEYFRAMES}</style>
      <span aria-hidden="true" data-ldr="">
        {shape}
      </span>
      <span className={showLabel ? "text-sm" : "sr-only"}>{label}</span>
    </span>
  );
}

/** 進捗 0〜1 に対する clip-path（上から見せる） */
export const revealClip = (p: number) =>
  `inset(0 0 ${Math.round((1 - Math.min(1, Math.max(0, p))) * 1000) / 10}% 0)`;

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

interface ImageGenerationLoaderProps {
  /** 画像 URL（data URI 可） */
  src?: string;
  alt?: string;
  /** 画像の代わりに描画するもの */
  children?: ReactNode;
  /** 0〜1。渡すと外から制御 */
  progress?: number;
  /** 自動で進めるときの ms */
  duration?: number;
  onComplete?: () => void;
  label?: string;
  className?: string;
}

export function ImageGenerationLoader({
  src,
  alt = "",
  children,
  progress,
  duration = 5000,
  onComplete,
  label = "画像を生成中",
  className = "",
}: ImageGenerationLoaderProps) {
  const reduced = useReducedMotion();
  const [auto, setAuto] = useState(0);
  const doneRef = useRef(onComplete);
  doneRef.current = onComplete;
  const controlled = progress !== undefined;

  useEffect(() => {
    if (controlled) return;
    if (reduced) {
      setAuto(1);
      return;
    }
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      // 最初は速く、終わりはゆっくり
      setAuto(1 - Math.pow(1 - t, 2));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [controlled, duration, reduced]);

  const p = controlled ? Math.min(1, Math.max(0, progress)) : auto;
  const done = p >= 1;
  useEffect(() => {
    if (done) doneRef.current?.();
  }, [done]);

  const pct = Math.round(p * 100);
  return (
    <div
      className={[
        "relative overflow-hidden rounded-2xl bg-slate-900",
        className,
      ].join(" ")}
    >
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={done ? "完了" : `${pct}%`}
        className="relative"
      >
        <div
          style={{
            clipPath: reduced ? undefined : revealClip(p),
            filter:
              done || reduced
                ? undefined
                : `blur(${Math.round((1 - p) * 8)}px)`,
          }}
        >
          {children ??
            (src ? (
              <img
                src={src}
                alt={alt}
                className="block h-full w-full object-cover"
              />
            ) : null)}
        </div>
        {!done && !reduced && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 h-12 -translate-y-full bg-gradient-to-b from-transparent to-sky-400/40"
            style={{ top: `${p * 100}%` }}
          >
            <div className="absolute inset-x-0 bottom-0 h-0.5 bg-sky-300 shadow-[0_0_12px_2px_rgba(125,211,252,0.9)]" />
          </div>
        )}
        {!done && (
          <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
            {label}… {pct}%
          </span>
        )}
      </div>
    </div>
  );
}
