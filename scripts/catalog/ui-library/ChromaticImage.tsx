/**
 * ChromaticImage — ホバーで RGB の 3 色がずれ、カーソルの方へ傾く画像（色収差の表現）
 *
 * 設計参考: Aceternity UI Chromatic Image
 * - 同じ画像を 3 枚重ね、SVG の feColorMatrix で R・G・B の 1 チャンネルずつに分け、mix-blend-mode: screen で足し合わせる
 *   （ずれが 0 のときは元の画像と同じ見た目になる）。canvas を使わないので別オリジンの画像でも動く
 * - ホバー中はカーソル位置で R と B を逆向きにずらし（channelShift）、perspective で傾ける（tiltFromPointer）
 * - 枠は role="img" + aria-label。3 枚の画像は装飾として alt="" と aria-hidden
 * - prefers-reduced-motion ではずれも傾きも付けない
 */

import { PointerEvent, useEffect, useId, useState } from "react";

/** 枠内のポインター位置から傾き（度）。中心で 0、端で ±max */
export function tiltFromPointer(
  x: number,
  y: number,
  width: number,
  height: number,
  max = 10,
) {
  const nx = width > 0 ? (x / width) * 2 - 1 : 0;
  const ny = height > 0 ? (y / height) * 2 - 1 : 0;
  const c = (n: number) => Math.max(-1, Math.min(1, n));
  return {
    rotateX: Number((-c(ny) * max).toFixed(2)),
    rotateY: Number((c(nx) * max).toFixed(2)),
    nx: c(nx),
    ny: c(ny),
  };
}

/** R と B を逆向きにずらす量（px）。ポインターの位置でずれる向きが変わる */
export function channelShift(
  intensity: number,
  nx: number,
  ny: number,
  active: boolean,
) {
  if (!active || intensity <= 0)
    return { r: { x: 0, y: 0 }, b: { x: 0, y: 0 } };
  const dx = intensity * (0.6 + 0.4 * Math.abs(nx)) * (nx < 0 ? -1 : 1);
  const dy = intensity * 0.5 * ny;
  return {
    r: { x: Number(dx.toFixed(2)), y: Number(dy.toFixed(2)) },
    b: { x: Number((-dx).toFixed(2)), y: Number((-dy).toFixed(2)) },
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

const CHANNELS = [
  { key: "r", matrix: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { key: "g", matrix: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { key: "b", matrix: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" },
] as const;

export interface ChromaticImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  /** ずれの大きさ（px） */
  intensity?: number;
  /** 傾きの最大（度） */
  tilt?: number;
  /** 角丸（px） */
  radius?: number;
  className?: string;
}

export function ChromaticImage({
  src,
  alt,
  width = 320,
  height = 200,
  intensity = 6,
  tilt = 10,
  radius = 16,
  className = "",
}: ChromaticImageProps) {
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const reduced = useReducedMotion();
  const active = pointer !== null && !reduced;
  const t = pointer
    ? tiltFromPointer(pointer.x, pointer.y, width, height, tilt)
    : { rotateX: 0, rotateY: 0, nx: 0, ny: 0 };
  const shift = channelShift(intensity, t.nx, t.ny, active);
  const offsets = { r: shift.r, g: { x: 0, y: 0 }, b: shift.b };

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setPointer({
      x: ((e.clientX - r.left) / (r.width || 1)) * width,
      y: ((e.clientY - r.top) / (r.height || 1)) * height,
    });
  };

  return (
    <div
      role="img"
      aria-label={alt}
      data-motion={reduced ? "reduced" : "full"}
      data-active={active || undefined}
      onPointerMove={onMove}
      onPointerLeave={() => setPointer(null)}
      className={["relative inline-block", className].join(" ")}
      style={{ width, height, perspective: 800 }}
    >
      <svg
        aria-hidden="true"
        focusable="false"
        width="0"
        height="0"
        className="absolute"
      >
        {CHANNELS.map((c) => (
          <filter
            key={c.key}
            id={`chroma-${base}-${c.key}`}
            colorInterpolationFilters="sRGB"
          >
            <feColorMatrix type="matrix" values={c.matrix} />
          </filter>
        ))}
      </svg>
      <div
        className="relative h-full w-full overflow-hidden bg-black"
        style={{
          borderRadius: radius,
          transform: `rotateX(${active ? t.rotateX : 0}deg) rotateY(${active ? t.rotateY : 0}deg)`,
          transition: reduced ? "none" : "transform 150ms ease-out",
          isolation: "isolate",
        }}
      >
        {CHANNELS.map((c, i) => {
          const o = offsets[c.key];
          return (
            <img
              key={c.key}
              src={src}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 h-full w-full select-none object-cover"
              style={{
                filter: `url(#chroma-${base}-${c.key})`,
                mixBlendMode: i === 0 ? "normal" : "screen",
                transform: `translate(${o.x}px, ${o.y}px) scale(${active ? 1.04 : 1})`,
                transition: reduced ? "none" : "transform 150ms ease-out",
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
