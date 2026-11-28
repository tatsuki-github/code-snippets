/**
 * IconCloud — アイコンや文字を球面に並べてゆっくり回す 3D 風の雲（技術スタックの紹介など）
 *
 * 設計参考: Magic UI Icon Cloud
 * - 球面上の配置は純粋関数 fibonacciSphere（偏りの少ない等分布）、回転は rotatePoint、画面への投影は projectPoint
 * - 毎フレームの位置は rAF で style を直接書き換える（React の再描画をしない）。奥のものほど小さく薄く
 * - ドラッグ（pointer イベント）で回せて、離すと慣性で減速する。フォーカス中は矢印キーでも回せる
 * - 全体は role="group" + aria-label、項目名は sr-only の一覧で伝える。reduced-motion では自動回転しない
 */

import { ReactNode, useEffect, useMemo, useRef, useState } from "react";

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** n 個の点を半径 r の球面に均等に並べる */
export function fibonacciSphere(n: number, r = 1): Point3[] {
  const golden = Math.PI * (3 - Math.sqrt(5));
  return Array.from({ length: n }, (_, i) => {
    const y = n === 1 ? 0 : 1 - (i / (n - 1)) * 2;
    const rad = Math.sqrt(1 - y * y);
    const th = golden * i;
    return { x: Math.cos(th) * rad * r, y: y * r, z: Math.sin(th) * rad * r };
  });
}

/** x 軸まわりに ax、y 軸まわりに ay（ラジアン）回す */
export function rotatePoint(p: Point3, ax: number, ay: number): Point3 {
  const cy = Math.cos(ay);
  const sy = Math.sin(ay);
  const x1 = p.x * cy + p.z * sy;
  const z1 = -p.x * sy + p.z * cy;
  const cx = Math.cos(ax);
  const sx = Math.sin(ax);
  return { x: x1, y: p.y * cx - z1 * sx, z: p.y * sx + z1 * cx };
}

/** 透視投影。z が手前（+）ほど大きく、不透明に */
export function projectPoint(p: Point3, radius: number, perspective = 2.5) {
  const scale = perspective / (perspective - p.z / radius);
  return {
    x: p.x * scale,
    y: p.y * scale,
    scale,
    opacity: Math.max(0.15, Math.min(1, 0.55 + (p.z / radius) * 0.45)),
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

export interface IconCloudItem {
  label: string;
  /** 表示（未指定なら label の文字） */
  icon?: ReactNode;
}

interface IconCloudProps {
  items: IconCloudItem[];
  size?: number;
  /** 1 秒あたりの自動回転（ラジアン） */
  speed?: number;
  "aria-label"?: string;
  className?: string;
}

export function IconCloud({
  items,
  size = 320,
  speed = 0.35,
  "aria-label": ariaLabel = "アイコンの雲",
  className = "",
}: IconCloudProps) {
  const reduced = useReducedMotion();
  const nodes = useRef<(HTMLDivElement | null)[]>([]);
  const rot = useRef({ ax: 0.3, ay: 0, vx: 0, vy: speed });
  const drag = useRef<{ x: number; y: number; t: number } | null>(null);
  const radius = size * 0.38;
  const count = items.length;
  const pts = useMemo(() => fibonacciSphere(count, radius), [count, radius]);
  const points = useRef<Point3[]>(pts);
  points.current = pts;

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const frame = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const r = rot.current;
      if (!drag.current) {
        const target = reduced ? 0 : speed;
        r.vy += (target - r.vy) * Math.min(1, dt * 1.5); // 慣性から自動回転へ戻す
        r.vx *= 1 - Math.min(1, dt * 2);
        r.ay += r.vy * dt;
        r.ax += r.vx * dt;
      }
      points.current.forEach((p, i) => {
        const el = nodes.current[i];
        if (!el) return;
        const q = projectPoint(rotatePoint(p, r.ax, r.ay), radius);
        el.style.transform = `translate(-50%, -50%) translate(${q.x}px, ${q.y}px) scale(${q.scale})`;
        el.style.opacity = String(q.opacity);
        el.style.zIndex = String(Math.round(q.scale * 100));
      });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [reduced, speed, radius]);

  return (
    <div
      role="group"
      aria-roledescription="回転する一覧"
      aria-label={ariaLabel}
      tabIndex={0}
      className={[
        "relative mx-auto touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
        className,
      ].join(" ")}
      style={{ width: size, height: size, cursor: "grab" }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const now = performance.now();
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        const r = rot.current;
        r.ay += dx * 0.01;
        r.ax -= dy * 0.01;
        const dt = Math.max(1, now - d.t) / 1000;
        r.vy = (dx * 0.01) / dt;
        r.vx = (-dy * 0.01) / dt;
        drag.current = { x: e.clientX, y: e.clientY, t: now };
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(e) => {
        const r = rot.current;
        const step = 0.15;
        if (e.key === "ArrowLeft") r.ay -= step;
        else if (e.key === "ArrowRight") r.ay += step;
        else if (e.key === "ArrowUp") r.ax += step;
        else if (e.key === "ArrowDown") r.ax -= step;
        else return;
        e.preventDefault();
      }}
    >
      <ul className="sr-only">
        {items.map((it) => (
          <li key={it.label}>{it.label}</li>
        ))}
      </ul>
      {items.map((it, i) => (
        <div
          key={it.label}
          aria-hidden="true"
          ref={(el) => {
            nodes.current[i] = el;
          }}
          className="absolute left-1/2 top-1/2 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-xs font-bold text-slate-700 shadow-md ring-1 ring-slate-200"
          style={{ transform: "translate(-50%, -50%)" }}
        >
          {it.icon ?? it.label.slice(0, 2)}
        </div>
      ))}
    </div>
  );
}
