/**
 * Particles — canvas に描く粒子の背景（ふわふわ漂う粒・きらめく粒・奥行きを持って回転する粒）
 *
 * 設計参考: Magic UI Particles, Magic UI Floating 3D Particles, Aceternity Sparkles
 * - Particles は粒がゆっくり漂い、カーソルの位置へ少しだけ寄る（staticity が大きいほど動かない）。ポインターは window で受けるので背景は操作を妨げない
 * - Sparkles は粒の明るさを sin で明滅させ、少しずつ上へ流す。密度（density）は面積あたりの数で指定する
 * - FloatingParticles3D は球の中に置いた点を Y 軸まわりに回し、透視投影（project3D）で 2D に描く。手前ほど大きく濃い
 * - canvas は rAF の中で描き始め、画面外・タブ非表示では止め、devicePixelRatio と ResizeObserver に追従する。reduced-motion では止めた 1 枚だけ描く
 * - 色・数・大きさは props で変えられる。装飾なので aria-hidden・pointer-events-none
 */

import {
  CSSProperties,
  ReactNode,
  RefObject,
  useEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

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

type Frame = { width: number; height: number; time: number; dt: number };

/** canvas のアニメーションループ（rAF で開始・解放、DPR・リサイズ・画面外・非表示・reduced-motion に対応） */
function useCanvasLoop(
  ref: RefObject<HTMLCanvasElement | null>,
  draw: (ctx: CanvasRenderingContext2D, f: Frame) => void,
  onResize?: (w: number, h: number) => void,
) {
  const drawRef = useRef(draw);
  const resizeRef = useRef(onResize);
  drawRef.current = draw;
  resizeRef.current = onResize;
  useEffect(() => {
    const canvas = ref.current;
    if (
      !canvas ||
      typeof window === "undefined" ||
      typeof window.requestAnimationFrame !== "function"
    )
      return;
    const reduce =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let ctx: CanvasRenderingContext2D | null = null;
    let id = 0;
    let disposed = false;
    let inView = true;
    let last = 0;
    let time = 0;
    let width = 0;
    let height = 0;
    const size = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = r.width;
      height = r.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
      resizeRef.current?.(width, height);
    };
    const paint = (dt: number) => {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      drawRef.current(ctx, { width, height, time, dt });
    };
    const running = () => !reduce && inView && !document.hidden;
    const frame = (now: number) => {
      id = 0;
      if (disposed) return;
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      time += dt;
      paint(dt);
      if (running()) id = window.requestAnimationFrame(frame);
    };
    const start = () => {
      if (!id && !disposed && ctx && running()) {
        last = 0;
        id = window.requestAnimationFrame(frame);
      }
    };
    const stop = () => {
      if (id) window.cancelAnimationFrame(id);
      id = 0;
    };
    // getContext は rAF の中で呼ぶ（jsdom などで即アンマウントされても呼ばれない）
    id = window.requestAnimationFrame(() => {
      id = 0;
      if (disposed) return;
      try {
        ctx = canvas.getContext("2d");
      } catch {
        ctx = null;
      }
      if (!ctx) return;
      size();
      paint(0);
      start();
    });
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!ctx) return;
            size();
            if (!running()) paint(0);
          })
        : null;
    ro?.observe(canvas);
    const io =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver((entries) => {
            inView = entries.some((e) => e.isIntersecting);
            if (inView) start();
            else stop();
          })
        : null;
    io?.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      stop();
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref]);
}

function Shell({
  children,
  className,
  style,
  reduced,
  canvasRef,
}: {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  reduced: boolean;
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const canvas = (
    <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
  );
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={reduced ? "reduce" : "full"}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={style}
      >
        {canvas}
      </div>
    );
  }
  return (
    <div
      data-motion={reduced ? "reduce" : "full"}
      className={cx("relative overflow-hidden", className)}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {canvas}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/** window 上のポインター位置を canvas 基準の座標で持つ（reduced-motion では追わない） */
function usePointer(
  ref: RefObject<HTMLCanvasElement | null>,
  enabled: boolean,
) {
  const pos = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;
    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      pos.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const onLeave = () => (pos.current = null);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, [ref, enabled]);
  return pos;
}

/** 面積と密度（1 万 px² あたりの数）から粒の数 */
export const particleCount = (width: number, height: number, density: number) =>
  Math.max(0, Math.round(((width * height) / 10000) * density));

/** カーソルへ寄る量。中心からのずれを staticity で割る（大きいほど動かない） */
export const magnetOffset = (
  pointer: { x: number; y: number } | null,
  width: number,
  height: number,
  staticity: number,
  depth = 1,
) =>
  pointer && staticity > 0
    ? {
        x: ((pointer.x - width / 2) / staticity) * depth,
        y: ((pointer.y - height / 2) / staticity) * depth,
      }
    : { x: 0, y: 0 };

/** Y 軸まわりに回す */
export const rotateY = (x: number, z: number, angle: number) => ({
  x: x * Math.cos(angle) + z * Math.sin(angle),
  z: -x * Math.sin(angle) + z * Math.cos(angle),
});

/** X 軸まわりに回す */
export const rotateX = (y: number, z: number, angle: number) => ({
  y: y * Math.cos(angle) - z * Math.sin(angle),
  z: y * Math.sin(angle) + z * Math.cos(angle),
});

/** 透視投影。視点からの距離 distance、焦点距離 focal。scale は手前ほど大きい */
export function project3D(
  x: number,
  y: number,
  z: number,
  focal: number,
  distance: number,
) {
  const scale = focal / Math.max(1e-3, distance + z);
  return { x: x * scale, y: y * scale, scale };
}

/* ------------------------------ Particles ------------------------------ */

export interface ParticlesProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 1 万 px² あたりの粒の数 */
  density?: number;
  color?: string;
  /** 粒の大きさ（半径 px） */
  size?: number;
  /** カーソルに寄りにくさ（大きいほど動かない） */
  staticity?: number;
  /** カーソルへ寄るなめらかさ（大きいほどゆっくり） */
  ease?: number;
  /** 漂う速さ（px / 秒） */
  drift?: number;
}

export function Particles({
  children,
  className,
  style,
  density = 6,
  color = "rgb(148 163 184)",
  size = 1.2,
  staticity = 50,
  ease = 50,
  drift = 12,
}: ParticlesProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const pointer = usePointer(ref, !reduced);
  const items = useRef<
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      o: number;
      depth: number;
      ox: number;
      oy: number;
    }[]
  >([]);
  useCanvasLoop(
    ref,
    (ctx, { width, height, dt }) => {
      ctx.fillStyle = color;
      for (const p of items.current) {
        p.x = (p.x + p.vx * dt + width) % width;
        p.y = (p.y + p.vy * dt + height) % height;
        const target = magnetOffset(
          pointer.current,
          width,
          height,
          staticity,
          p.depth,
        );
        p.ox += (target.x - p.ox) / Math.max(1, ease);
        p.oy += (target.y - p.oy) / Math.max(1, ease);
        ctx.globalAlpha = p.o;
        ctx.beginPath();
        ctx.arc(p.x + p.ox, p.y + p.oy, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    (w, h) => {
      items.current = Array.from(
        { length: particleCount(w, h, density) },
        () => {
          const a = Math.random() * Math.PI * 2;
          const v = drift * (0.3 + Math.random() * 0.7);
          return {
            x: Math.random() * w,
            y: Math.random() * h,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v,
            r: size * (0.5 + Math.random()),
            o: 0.2 + Math.random() * 0.6,
            depth: 0.3 + Math.random() * 1.4,
            ox: 0,
            oy: 0,
          };
        },
      );
    },
  );
  return (
    <Shell
      canvasRef={ref}
      reduced={reduced}
      className={className}
      style={style}
    >
      {children}
    </Shell>
  );
}

/* ------------------------------ Sparkles ------------------------------ */

export interface SparklesProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 1 万 px² あたりの粒の数 */
  density?: number;
  color?: string;
  minSize?: number;
  maxSize?: number;
  /** 明滅の速さ（倍率） */
  speed?: number;
}

export function Sparkles({
  children,
  className,
  style,
  density = 30,
  color = "rgb(255 255 255)",
  minSize = 0.4,
  maxSize = 1.4,
  speed = 1,
}: SparklesProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const items = useRef<
    {
      x: number;
      y: number;
      r: number;
      phase: number;
      rate: number;
      rise: number;
    }[]
  >([]);
  useCanvasLoop(
    ref,
    (ctx, { height, time, dt }) => {
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      for (const p of items.current) {
        p.y -= p.rise * dt;
        if (p.y < -2) p.y = height + 2;
        const level = 0.5 + 0.5 * Math.sin(time * p.rate * speed + p.phase);
        ctx.globalAlpha = 0.1 + level * 0.9;
        ctx.shadowBlur = level > 0.85 ? 6 : 0;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.6 + level * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    },
    (w, h) => {
      items.current = Array.from(
        { length: particleCount(w, h, density) },
        () => ({
          x: Math.random() * w,
          y: Math.random() * h,
          r: minSize + Math.random() * (maxSize - minSize),
          phase: Math.random() * Math.PI * 2,
          rate: 1 + Math.random() * 3,
          rise: 2 + Math.random() * 8,
        }),
      );
    },
  );
  return (
    <Shell
      canvasRef={ref}
      reduced={reduced}
      className={className}
      style={style}
    >
      {children}
    </Shell>
  );
}

/* ------------------------------ FloatingParticles3D ------------------------------ */

export interface FloatingParticles3DProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  count?: number;
  color?: string;
  /** 1 秒あたりの回転（ラジアン） */
  rotationSpeed?: number;
  /** 点の大きさ（手前での半径 px） */
  size?: number;
  /** カーソルで傾ける */
  interactive?: boolean;
}

export function FloatingParticles3D({
  children,
  className,
  style,
  count = 220,
  color = "rgb(129 140 248)",
  rotationSpeed = 0.25,
  size = 2.2,
  interactive = true,
}: FloatingParticles3DProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const pointer = usePointer(ref, interactive && !reduced);
  const tilt = useRef(0);
  // 半径 1 の球の中に一様に置く（棄却法）
  const points = useRef<{ x: number; y: number; z: number }[]>([]);
  if (points.current.length !== count) {
    const list: { x: number; y: number; z: number }[] = [];
    while (list.length < count) {
      const x = Math.random() * 2 - 1;
      const y = Math.random() * 2 - 1;
      const z = Math.random() * 2 - 1;
      if (x * x + y * y + z * z <= 1) list.push({ x, y, z });
    }
    points.current = list;
  }
  useCanvasLoop(ref, (ctx, { width, height, time }) => {
    const radius = Math.min(width, height) * 0.42;
    const target =
      pointer.current && height
        ? ((pointer.current.y - height / 2) / height) * 0.8
        : 0;
    tilt.current += (target - tilt.current) * 0.05;
    const angle = time * rotationSpeed;
    const projected = points.current.map((p) => {
      const ry = rotateY(p.x, p.z, angle);
      const rx = rotateX(p.y, ry.z, tilt.current);
      const q = project3D(
        ry.x * radius,
        rx.y * radius,
        rx.z * radius,
        radius * 2.5,
        radius * 2.5,
      );
      return { ...q, z: rx.z };
    });
    // 奥から順に描く
    projected.sort((a, b) => b.z - a.z);
    ctx.fillStyle = color;
    for (const q of projected) {
      ctx.globalAlpha = Math.min(1, Math.max(0.08, (q.scale - 0.6) * 1.2));
      ctx.beginPath();
      ctx.arc(
        width / 2 + q.x,
        height / 2 + q.y,
        Math.max(0.3, size * q.scale * 0.8),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  });
  return (
    <Shell
      canvasRef={ref}
      reduced={reduced}
      className={className}
      style={style}
    >
      {children}
    </Shell>
  );
}
