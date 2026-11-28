/**
 * Marquee3D — 斜めに傾けた平面の上を、画像の列が交互に逆方向へ流れ続ける 3D マーキー
 *
 * 設計参考: Aceternity UI 3D Marquee
 * - 画像を splitColumns で列に分け、列ごとに 2 回並べて半分だけ動かす CSS アニメーションで継ぎ目なくループする
 * - 偶数列は上へ、奇数列は下へ流す。平面は rotateX / rotateZ で傾け、遠近は perspective で付ける
 * - ホバー・フォーカス中と停止ボタンで止まる（WCAG 2.2.2）。prefers-reduced-motion では流さずに並べるだけにする
 * - 複製した側の画像は aria-hidden（読み上げが 2 回にならない）。全体は名前付きの region
 */

import { useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 配列を columns 列に、上から順に配る（i 番目は i % columns 列目） */
export function splitColumns<T>(items: readonly T[], columns: number): T[][] {
  const n = Math.max(1, Math.floor(columns));
  const out: T[][] = Array.from({ length: n }, () => []);
  items.forEach((it, i) => out[i % n].push(it));
  return out;
}

export interface Marquee3DImage {
  src: string;
  alt?: string;
}

export interface Marquee3DProps {
  images: Marquee3DImage[];
  columns?: number;
  /** 1 周の秒数 */
  duration?: number;
  className?: string;
  "aria-label"?: string;
}

export function Marquee3D({
  images,
  columns = 4,
  duration = 30,
  className,
  "aria-label": ariaLabel = "画像ギャラリー",
}: Marquee3DProps) {
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState(false);
  const cols = splitColumns(images, columns);
  const state = paused || hold ? "paused" : "running";
  return (
    <section
      aria-label={ariaLabel}
      className={cx(
        "relative h-[28rem] overflow-hidden rounded-3xl bg-slate-950",
        className,
      )}
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setHold(false);
      }}
    >
      <style>{`@keyframes m3d-up{to{transform:translateY(-50%)}}@keyframes m3d-down{from{transform:translateY(-50%)}to{transform:translateY(0)}}@media (prefers-reduced-motion: reduce){[data-m3d-col]{animation:none!important}[data-m3d-clone]{display:none}}`}</style>
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{ perspective: 1200 }}
      >
        <div
          className="grid w-[150%] shrink-0 gap-6"
          style={{
            gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))`,
            transform: "rotateX(50deg) rotateZ(-38deg)",
            transformStyle: "preserve-3d",
          }}
        >
          {cols.map((col, c) => (
            <div
              key={c}
              data-m3d-col=""
              className="flex flex-col gap-6"
              style={{
                animationName: c % 2 ? "m3d-down" : "m3d-up",
                animationDuration: `${duration + c * 3}s`,
                animationTimingFunction: "linear",
                animationIterationCount: "infinite",
                animationPlayState: state,
              }}
            >
              {[0, 1].map((copy) =>
                col.map((img, i) => (
                  <img
                    key={`${copy}-${i}`}
                    data-m3d-clone={copy ? "" : undefined}
                    aria-hidden={copy ? true : undefined}
                    src={img.src}
                    alt={copy ? "" : (img.alt ?? "")}
                    draggable={false}
                    className="aspect-[4/3] w-full rounded-xl object-cover shadow-2xl ring-1 ring-white/10"
                  />
                )),
              )}
            </div>
          ))}
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/40 via-transparent to-slate-950/70"
      />
      <button
        type="button"
        aria-pressed={paused}
        onClick={() => setPaused((p) => !p)}
        className="absolute bottom-3 right-3 rounded-md bg-white/90 px-2.5 py-1 text-xs font-medium text-slate-800 shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {paused ? "再生" : "停止"}
      </button>
    </section>
  );
}
