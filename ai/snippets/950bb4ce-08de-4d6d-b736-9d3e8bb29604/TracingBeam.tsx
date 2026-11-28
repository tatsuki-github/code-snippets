/**
 * TracingBeam — 記事の左に縦線を引き、読んでいる位置（スクロール位置）まで光の線が伸びる
 *
 * 設計参考: Aceternity Tracing Beam
 * - どこまで読んだかは純粋関数 readingProgress(top, height, viewport, anchor)（画面の anchor の高さが本文のどこにあるか）
 * - 本文の高さは ResizeObserver で測り、SVG の縦線の長さに合わせる。光の線はグラデーションで先端が明るい
 * - 線と先頭の丸は装飾なので aria-hidden。本文はそのまま読める。scroll は passive リスナー＋rAF
 * - prefers-reduced-motion では伸びる遷移を付けず、位置にそのまま合わせる
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

/** 画面の anchor（0〜1）の高さが、要素の何割の位置にあるか */
export function readingProgress(
  top: number,
  height: number,
  viewport: number,
  anchor = 0.5,
): number {
  if (!(height > 0)) return 0;
  return Math.min(1, Math.max(0, (viewport * anchor - top) / height));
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

interface TracingBeamProps {
  children: ReactNode;
  scrollContainer?: ScrollRoot;
  className?: string;
}

export function TracingBeam({
  children,
  scrollContainer,
  className = "",
}: TracingBeamProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const [p, setP] = useState(0);
  const gid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const box = scrollContainer?.current ?? null;
    const src: HTMLElement | Window = box ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const top = box ? r.top - box.getBoundingClientRect().top : r.top;
      setP(
        readingProgress(
          top,
          r.height,
          box ? box.clientHeight : window.innerHeight,
        ),
      );
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    src.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      src.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [scrollContainer]);

  const len = Math.round(p * height);
  const started = p > 0.01;
  return (
    <div
      className={["relative mx-auto w-full max-w-3xl pl-12", className].join(
        " ",
      )}
    >
      <div aria-hidden="true" className="absolute left-3 top-1">
        <div
          className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm"
          style={{ transition: reduced ? undefined : "box-shadow 200ms" }}
        >
          <span
            className={[
              "h-2.5 w-2.5 rounded-full border",
              started
                ? "border-sky-600 bg-sky-500"
                : "border-emerald-600 bg-emerald-500",
            ].join(" ")}
          />
        </div>
        <svg
          width="20"
          height={height}
          viewBox={`0 0 20 ${Math.max(1, height)}`}
          className="mt-1 block"
        >
          <defs>
            <linearGradient
              id={`tb-${gid}`}
              x1="0"
              x2="0"
              y1="0"
              y2="1"
              gradientUnits="objectBoundingBox"
            >
              <stop offset="0" stopColor="#18cCFC" stopOpacity="0" />
              <stop offset="0.6" stopColor="#6344F5" />
              <stop offset="1" stopColor="#AE48FF" />
            </linearGradient>
          </defs>
          <line
            x1="10"
            y1="0"
            x2="10"
            y2={height}
            className="stroke-slate-200"
            strokeWidth="1.5"
          />
          {len > 1 && (
            <rect
              x="9"
              y="0"
              width="2"
              height={len}
              rx="1"
              fill={`url(#tb-${gid})`}
              style={{
                transition: reduced ? undefined : "height 120ms linear",
              }}
            />
          )}
        </svg>
      </div>
      <div ref={ref}>{children}</div>
    </div>
  );
}
