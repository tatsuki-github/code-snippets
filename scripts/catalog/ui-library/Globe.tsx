/**
 * Globe — 陸を点で描いた地球儀が自転し、ドラッグで回せる。指定地点に印、地点間に弧を描く
 *
 * 設計参考: Magic UI Globe, Aceternity GitHub Globe, Aceternity 3D Globe
 * - 陸の判定は worldLand.ts の isLand。球面に均等に打った点（fibonacci 配置）のうち陸だけを残して点描する
 * - 緯度経度→3D は latLonToVector、自転と傾きは rotateGlobe、弧は大円補間に高さを足した globeArc（すべて純粋関数）
 * - canvas への描画は rAF の中で始め（getContext は try/catch）、破棄時に止める。devicePixelRatio に合わせて鮮明に
 * - ドラッグ（pointer）と矢印キーで回せる。地点名は sr-only の一覧で伝える。reduced-motion では自転と弧の光を止める
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { isLand } from "./worldLand";

export interface GlobeVector {
  x: number;
  y: number;
  z: number;
}
export interface GlobeMarker {
  lat: number;
  lon: number;
  label: string;
}
export interface GlobeArc {
  from: [lat: number, lon: number];
  to: [lat: number, lon: number];
}

const RAD = Math.PI / 180;

/** 緯度経度（度）→ 単位球上の点。経度 0・緯度 0 が手前（z=1） */
export function latLonToVector(lat: number, lon: number): GlobeVector {
  const p = lat * RAD;
  const l = lon * RAD;
  return {
    x: Math.cos(p) * Math.sin(l),
    y: Math.sin(p),
    z: Math.cos(p) * Math.cos(l),
  };
}

/** 経度方向に spin、上下に tilt（ラジアン）回した位置。z>0 が見えている側 */
export function rotateGlobe(
  v: GlobeVector,
  spin: number,
  tilt: number,
): GlobeVector {
  const cs = Math.cos(spin);
  const ss = Math.sin(spin);
  const x = v.x * cs - v.z * ss;
  const z1 = v.x * ss + v.z * cs;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);
  return { x, y: v.y * ct - z1 * st, z: v.y * st + z1 * ct };
}

/** 2 地点を結ぶ大円の弧（steps+1 点）。中ほどを lift だけ持ち上げる */
export function globeArc(
  from: [number, number],
  to: [number, number],
  steps = 32,
  lift = 0.25,
): GlobeVector[] {
  const a = latLonToVector(from[0], from[1]);
  const b = latLonToVector(to[0], to[1]);
  const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
  const w = Math.acos(dot);
  const out: GlobeVector[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(w);
    const k1 = s < 1e-6 ? 1 - t : Math.sin((1 - t) * w) / s;
    const k2 = s < 1e-6 ? t : Math.sin(t * w) / s;
    const h = 1 + Math.sin(Math.PI * t) * lift * Math.min(1, w / 1.2);
    out.push({
      x: (a.x * k1 + b.x * k2) * h,
      y: (a.y * k1 + b.y * k2) * h,
      z: (a.z * k1 + b.z * k2) * h,
    });
  }
  return out;
}

let dotCache: GlobeVector[] | null = null;
/** 陸の点（初回だけ計算） */
export function globeLandDots(samples = 5000): GlobeVector[] {
  if (dotCache && samples === 5000) return dotCache;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const out: GlobeVector[] = [];
  for (let i = 0; i < samples; i++) {
    const y = 1 - (i / (samples - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const v = { x: Math.cos(th) * r, y, z: Math.sin(th) * r };
    const lat = Math.asin(y) / RAD;
    const lon = Math.atan2(v.x, v.z) / RAD;
    if (isLand(lat, lon)) out.push(v);
  }
  if (samples === 5000) dotCache = out;
  return out;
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

interface GlobeProps {
  size?: number;
  markers?: GlobeMarker[];
  arcs?: GlobeArc[];
  /** 自転の速さ（度 / 秒） */
  speed?: number;
  /** 最初に正面に向ける経度 */
  initialLon?: number;
  /** 傾き（度） */
  tilt?: number;
  dotColor?: string;
  markerColor?: string;
  arcColor?: string;
  "aria-label"?: string;
  className?: string;
}

export function Globe({
  size = 360,
  markers = [],
  arcs = [],
  speed = 8,
  initialLon = 135,
  tilt = 15,
  dotColor = "148,163,184",
  markerColor = "56,189,248",
  arcColor = "129,140,248",
  "aria-label": ariaLabel = "地球儀",
  className = "",
}: GlobeProps) {
  const reduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const view = useRef({ spin: initialLon * RAD, tilt: tilt * RAD });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const arcPoints = useMemo(
    () => arcs.map((a) => globeArc(a.from, a.to)),
    [arcs],
  );
  const markerVecs = useMemo(
    () => markers.map((m) => latLonToVector(m.lat, m.lon)),
    [markers],
  );

  useEffect(() => {
    let raf = 0;
    let ctx: CanvasRenderingContext2D | null = null;
    let dots: GlobeVector[] = [];
    let last = 0;
    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (!ctx) {
        try {
          ctx = canvas.getContext("2d");
        } catch {
          ctx = null;
        }
        if (!ctx) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = size * dpr;
        canvas.height = size * dpr;
        ctx.scale(dpr, dpr);
        dots = globeLandDots();
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (!reduced && !drag.current) view.current.spin -= speed * RAD * dt;
      const { spin, tilt: t } = view.current;
      const R = size * 0.42;
      const c = size / 2;
      ctx.clearRect(0, 0, size, size);
      // 球体
      const g = ctx.createRadialGradient(
        c - R * 0.3,
        c - R * 0.3,
        R * 0.1,
        c,
        c,
        R,
      );
      g.addColorStop(0, "rgba(30,41,59,0.95)");
      g.addColorStop(1, "rgba(2,6,23,1)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c, c, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${arcColor},0.35)`;
      ctx.lineWidth = 1;
      ctx.stroke();
      // 陸の点
      for (const d of dots) {
        const p = rotateGlobe(d, spin, t);
        if (p.z <= 0) continue;
        ctx.fillStyle = `rgba(${dotColor},${0.25 + p.z * 0.75})`;
        const s = 1.1 + p.z * 0.9;
        ctx.fillRect(c + p.x * R - s / 2, c - p.y * R - s / 2, s, s);
      }
      // 弧
      arcPoints.forEach((pts, ai) => {
        const proj = pts.map((v) => rotateGlobe(v, spin, t));
        ctx!.strokeStyle = `rgba(${arcColor},0.8)`;
        ctx!.lineWidth = 1.5;
        ctx!.beginPath();
        let pen = false;
        for (const p of proj) {
          if (p.z <= 0) {
            pen = false;
            continue;
          }
          const x = c + p.x * R;
          const y = c - p.y * R;
          if (pen) ctx!.lineTo(x, y);
          else ctx!.moveTo(x, y);
          pen = true;
        }
        ctx!.stroke();
        if (!reduced) {
          const k = ((now / 2200 + ai * 0.37) % 1) * (proj.length - 1);
          const p = proj[Math.floor(k)];
          if (p && p.z > 0) {
            ctx!.fillStyle = "rgba(255,255,255,0.95)";
            ctx!.beginPath();
            ctx!.arc(c + p.x * R, c - p.y * R, 2.2, 0, Math.PI * 2);
            ctx!.fill();
          }
        }
      });
      // 印
      markerVecs.forEach((v) => {
        const p = rotateGlobe(v, spin, t);
        if (p.z <= 0) return;
        const x = c + p.x * R;
        const y = c - p.y * R;
        const pulse = reduced ? 0.5 : (now / 1400) % 1;
        ctx!.strokeStyle = `rgba(${markerColor},${1 - pulse})`;
        ctx!.lineWidth = 1.5;
        ctx!.beginPath();
        ctx!.arc(x, y, 3 + pulse * 9, 0, Math.PI * 2);
        ctx!.stroke();
        ctx!.fillStyle = `rgb(${markerColor})`;
        ctx!.beginPath();
        ctx!.arc(x, y, 3, 0, Math.PI * 2);
        ctx!.fill();
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [
    size,
    speed,
    reduced,
    arcPoints,
    markerVecs,
    dotColor,
    markerColor,
    arcColor,
  ]);

  const rotateBy = (dx: number, dy: number) => {
    const v = view.current;
    v.spin += dx;
    v.tilt = Math.max(-1.1, Math.min(1.1, v.tilt + dy));
  };

  return (
    <div
      role="group"
      aria-roledescription="地球儀"
      aria-label={ariaLabel}
      tabIndex={0}
      className={[
        "relative mx-auto touch-none select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
        className,
      ].join(" ")}
      style={{ width: size, height: size, maxWidth: "100%", cursor: "grab" }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        rotateBy(-(e.clientX - d.x) * 0.008, (e.clientY - d.y) * 0.008);
        drag.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        const step = 0.12;
        if (e.key === "ArrowLeft") rotateBy(step, 0);
        else if (e.key === "ArrowRight") rotateBy(-step, 0);
        else if (e.key === "ArrowUp") rotateBy(0, step);
        else if (e.key === "ArrowDown") rotateBy(0, -step);
        else return;
        e.preventDefault();
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        width={size}
        height={size}
        style={{ width: "100%", height: "100%" }}
      />
      {markers.length > 0 && (
        <ul className="sr-only" aria-label="地点">
          {markers.map((m) => (
            <li key={`${m.label}-${m.lat}-${m.lon}`}>{m.label}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
