/**
 * Meteors — 斜めに降る流星（DOM + CSS）と、canvas に描く星空・ときどき横切る流れ星
 *
 * 設計参考: Magic UI Meteors, Aceternity Meteor Effect, Aceternity Shooting Stars and Stars Background
 * - Meteors は流星の位置・遅れ・長さをシード付き乱数（meteorLayout）で決め、CSS アニメーションだけで降らせる
 * - StarsBackground は面積あたりの密度（starCount）で星を置き、一部だけまたたかせる。ShootingStars は間隔を空けて 1 本ずつ流す
 * - canvas は rAF の中で描き始め、画面外（IntersectionObserver）・タブ非表示では止め、devicePixelRatio と ResizeObserver に追従する
 * - prefers-reduced-motion では流星・流れ星を出さず、星空は止めた 1 枚だけを描く
 * - 色はすべて props で変えられる。装飾なので aria-hidden・pointer-events-none、子要素ありなら背景として重ねる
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

/** シード付き乱数（mulberry32） */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 流星の配置（開始位置の %・遅れと長さの秒・尾の長さ px） */
export function meteorLayout(count: number, seed = 1) {
  const rand = seededRandom(seed);
  return Array.from({ length: Math.max(0, count) }, () => ({
    left: Math.round(rand() * 120 - 10),
    top: Math.round(rand() * 40 - 20),
    delay: +(rand() * 6).toFixed(2),
    duration: +(3 + rand() * 6).toFixed(2),
    tail: Math.round(40 + rand() * 50),
  }));
}

/** 面積と密度（1px² あたり）から星の数 */
export const starCount = (width: number, height: number, density: number) =>
  Math.max(0, Math.floor(width * height * density));

/** 流れ星を 1 本生む（画面の左上寄りから angle 度の向きへ） */
export function spawnShootingStar(
  width: number,
  height: number,
  rand: () => number,
  angle = 30,
  speed = 600,
) {
  const rad = (angle * Math.PI) / 180;
  return {
    x: rand() * width * 0.7,
    y: rand() * height * 0.4,
    vx: Math.cos(rad) * speed,
    vy: Math.sin(rad) * speed,
    life: 0,
  };
}

/* ------------------------------ Meteors ------------------------------ */

export interface MeteorsProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  count?: number;
  color?: string;
  /** 落ちる角度（度。0 = 真横、90 = 真下） */
  angle?: number;
  seed?: number;
}

export function Meteors({
  children,
  className,
  style,
  count = 20,
  color = "rgb(148 163 184)",
  angle = 215,
  seed = 1,
}: MeteorsProps) {
  const reduced = useReducedMotion();
  const layer = reduced ? null : (
    <>
      <style>{`@keyframes meteor-fall{0%{transform:rotate(var(--meteor-angle)) translateX(0);opacity:1}70%{opacity:1}100%{transform:rotate(var(--meteor-angle)) translateX(-600px);opacity:0}}`}</style>
      {meteorLayout(count, seed).map((m, i) => (
        <span
          key={i}
          data-meteor=""
          className="absolute h-0.5 w-0.5 rounded-full"
          style={
            {
              "--meteor-angle": `${angle}deg`,
              left: `${m.left}%`,
              top: `${m.top}%`,
              background: color,
              boxShadow: `0 0 0 1px rgb(255 255 255 / 0.1)`,
              transform: `rotate(${angle}deg)`,
              opacity: 0,
              animationName: "meteor-fall",
              animationDuration: `${m.duration}s`,
              animationDelay: `${m.delay}s`,
              animationTimingFunction: "linear",
              animationIterationCount: "infinite",
            } as CSSProperties
          }
        >
          <span
            className="absolute top-1/2 h-px -translate-y-1/2"
            style={{
              width: m.tail,
              background: `linear-gradient(to right, ${color}, transparent)`,
            }}
          />
        </span>
      ))}
    </>
  );
  const motion = reduced ? "reduce" : "full";
  if (children == null) {
    return (
      <div
        aria-hidden
        data-motion={motion}
        className={cx(
          "pointer-events-none absolute inset-0 overflow-hidden",
          className,
        )}
        style={style}
      >
        {layer}
      </div>
    );
  }
  return (
    <div
      data-motion={motion}
      className={cx("relative overflow-hidden", className)}
      style={style}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {layer}
      </div>
      <div className="relative">{children}</div>
    </div>
  );
}

/* ------------------------------ StarsBackground ------------------------------ */

export interface StarsBackgroundProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 1px² あたりの星の数 */
  density?: number;
  /** またたく星の割合（0〜1） */
  twinkleRatio?: number;
  color?: string;
  minRadius?: number;
  maxRadius?: number;
}

export function StarsBackground({
  children,
  className,
  style,
  density = 0.00015,
  twinkleRatio = 0.6,
  color = "rgb(255 255 255)",
  minRadius = 0.4,
  maxRadius = 1.2,
}: StarsBackgroundProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const stars = useRef<
    {
      x: number;
      y: number;
      r: number;
      o: number;
      twinkle: boolean;
      speed: number;
      phase: number;
    }[]
  >([]);
  useCanvasLoop(
    ref,
    (ctx, { time }) => {
      ctx.fillStyle = color;
      for (const s of stars.current) {
        ctx.globalAlpha = s.twinkle
          ? s.o * (0.5 + 0.5 * Math.sin(time * s.speed + s.phase))
          : s.o;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    (w, h) => {
      stars.current = Array.from({ length: starCount(w, h, density) }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: minRadius + Math.random() * (maxRadius - minRadius),
        o: 0.5 + Math.random() * 0.5,
        twinkle: Math.random() < twinkleRatio,
        speed: 0.5 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
      }));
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

/* ------------------------------ ShootingStars ------------------------------ */

export interface ShootingStarsProps {
  children?: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** 次の流れ星までの秒数（最小・最大） */
  minDelay?: number;
  maxDelay?: number;
  /** 速さ（px / 秒） */
  speed?: number;
  /** 進む角度（度） */
  angle?: number;
  starColor?: string;
  trailColor?: string;
  /** 尾の長さ（px） */
  trailLength?: number;
}

export function ShootingStars({
  children,
  className,
  style,
  minDelay = 1.2,
  maxDelay = 4.2,
  speed = 600,
  angle = 30,
  starColor = "rgb(156 64 255)",
  trailColor = "rgb(37 99 235)",
  trailLength = 140,
}: ShootingStarsProps) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);
  const state = useRef<{
    star: ReturnType<typeof spawnShootingStar> | null;
    wait: number;
  }>({ star: null, wait: minDelay });
  useCanvasLoop(ref, (ctx, { width, height, dt }) => {
    const st = state.current;
    if (!st.star) {
      st.wait -= dt;
      if (st.wait <= 0 && dt > 0)
        st.star = spawnShootingStar(width, height, Math.random, angle, speed);
      return;
    }
    const s = st.star;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life += dt;
    const len = Math.min(trailLength, s.life * speed);
    const ux = s.vx / speed;
    const uy = s.vy / speed;
    const grad = ctx.createLinearGradient(
      s.x,
      s.y,
      s.x - ux * len,
      s.y - uy * len,
    );
    grad.addColorStop(0, starColor);
    grad.addColorStop(1, "transparent");
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - ux * len, s.y - uy * len);
    ctx.stroke();
    ctx.fillStyle = trailColor;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
    if (s.x - ux * len > width || s.y - uy * len > height) {
      st.star = null;
      st.wait = minDelay + Math.random() * Math.max(0, maxDelay - minDelay);
    }
  });
  // reduced-motion では 1 フレーム（dt = 0）しか描かれないので、流れ星は生まれない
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
