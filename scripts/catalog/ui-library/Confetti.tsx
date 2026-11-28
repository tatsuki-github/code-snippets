/**
 * Confetti — canvas の紙吹雪（ref の fire()・useConfetti フック・ボタン位置から噴き出す ConfettiButton）
 *
 * 設計参考: Magic UI Confetti（canvas-confetti 風の API）
 * - 粒子は位置・速度・回転・寿命を持つ値で、createParticles で生成し stepParticle で 1 フレーム進める（純粋関数）
 * - <Confetti ref> は親要素いっぱいの canvas、useConfetti は呼んだときだけ画面全体の canvas を body に足し、破棄時に外す
 * - rAF は粒子が残っている間だけ回す。canvas の取得は発射時（イベント内）または rAF 内で、jsdom / SSR では何もしない
 * - canvas は aria-hidden・pointer-events なし。devicePixelRatio に合わせて解像度を上げる
 * - prefers-reduced-motion では発射しない（fire() は false を返す）
 */

import {
  ButtonHTMLAttributes,
  forwardRef,
  MouseEvent,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";

export interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  spin: number;
  tilt: number;
  size: number;
  color: string;
  shape: "square" | "circle" | "strip";
  life: number;
  ttl: number;
}

export interface FireOptions {
  /** 発射位置（描画領域に対する 0〜1） */
  origin?: { x: number; y: number };
  particleCount?: number;
  /** 発射方向（度。90 が真上） */
  angle?: number;
  /** 広がり（度） */
  spread?: number;
  /** 初速（px / フレーム） */
  startVelocity?: number;
  gravity?: number;
  /** 毎フレームの減速率 */
  decay?: number;
  /** 寿命（フレーム） */
  ticks?: number;
  colors?: string[];
  shapes?: ConfettiParticle["shape"][];
  /** 大きさの倍率 */
  scalar?: number;
}

const DEFAULTS: Required<FireOptions> = {
  origin: { x: 0.5, y: 0.6 },
  particleCount: 80,
  angle: 90,
  spread: 70,
  startVelocity: 14,
  gravity: 0.35,
  decay: 0.94,
  ticks: 160,
  colors: ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#a855f7"],
  shapes: ["square", "circle", "strip"],
  scalar: 1,
};

/** 既定値を埋めたオプション */
export function resolveOptions(opts: FireOptions = {}): Required<FireOptions> {
  return {
    ...DEFAULTS,
    ...opts,
    origin: { ...DEFAULTS.origin, ...opts.origin },
  };
}

/** 紙吹雪の粒子を生成する（rand を差し替えると結果を固定できる） */
export function createParticles(
  options: FireOptions,
  width: number,
  height: number,
  rand: () => number = Math.random,
): ConfettiParticle[] {
  const o = resolveOptions(options);
  const list: ConfettiParticle[] = [];
  for (let i = 0; i < Math.max(0, Math.round(o.particleCount)); i++) {
    const a = ((o.angle + (rand() - 0.5) * o.spread) * Math.PI) / 180;
    const v = o.startVelocity * (0.55 + rand() * 0.45);
    list.push({
      x: o.origin.x * width,
      y: o.origin.y * height,
      vx: Math.cos(a) * v,
      vy: -Math.sin(a) * v,
      rotation: rand() * 360,
      spin: (rand() - 0.5) * 20,
      tilt: rand() * Math.PI,
      size: (5 + rand() * 5) * o.scalar,
      color:
        o.colors[Math.floor(rand() * o.colors.length) % o.colors.length] ??
        "#f43f5e",
      shape:
        o.shapes[Math.floor(rand() * o.shapes.length) % o.shapes.length] ??
        "square",
      life: 0,
      ttl: o.ticks * (0.8 + rand() * 0.4),
    });
  }
  return list;
}

/** 粒子を frames フレームぶん進める（新しい値を返す） */
export function stepParticle(
  p: ConfettiParticle,
  frames: number,
  gravity: number,
  decay: number,
): ConfettiParticle {
  const k = Math.pow(decay, frames);
  const vx = p.vx * k;
  const vy = p.vy * k + gravity * frames;
  return {
    ...p,
    x: p.x + vx * frames,
    y: p.y + vy * frames,
    vx,
    vy,
    rotation: p.rotation + p.spin * frames,
    tilt: p.tilt + 0.1 * frames,
    life: p.life + frames,
  };
}

/** 要素の位置（getBoundingClientRect）から、表示領域に対する発射位置（0〜1） */
export function originFromRect(
  rect: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number },
) {
  return {
    x: viewport.width > 0 ? (rect.left + rect.width / 2) / viewport.width : 0.5,
    y:
      viewport.height > 0
        ? (rect.top + rect.height / 2) / viewport.height
        : 0.5,
  };
}

const prefersReduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface Engine {
  fire: (o?: FireOptions) => boolean;
  clear: () => void;
  destroy: () => void;
}

/** canvas に紙吹雪を描くエンジン（粒子が残っている間だけ rAF を回す） */
function createEngine(
  canvas: HTMLCanvasElement,
  defaults: FireOptions,
): Engine {
  let ctx: CanvasRenderingContext2D | null = null;
  let particles: { p: ConfettiParticle; gravity: number; decay: number }[] = [];
  let raf = 0;
  let last = 0;
  let w = 0;
  let h = 0;
  let dpr = 1;

  const size = () => {
    w = canvas.clientWidth || canvas.getBoundingClientRect().width;
    h = canvas.clientHeight || canvas.getBoundingClientRect().height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, Math.round(w * dpr));
    const ch = Math.max(1, Math.round(h * dpr));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
  };

  const draw = (now: number) => {
    raf = 0;
    if (!ctx) return;
    const frames = last ? Math.min(4, (now - last) / 16.67) : 1;
    last = now;
    particles = particles
      .map((e) => ({ ...e, p: stepParticle(e.p, frames, e.gravity, e.decay) }))
      .filter((e) => e.p.life < e.p.ttl && e.p.y < h + 40);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (const { p } of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.ttl);
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rotation * Math.PI) / 180);
      ctx.scale(1, Math.abs(Math.cos(p.tilt)) * 0.8 + 0.2);
      ctx.fillStyle = p.color;
      if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === "strip") {
        ctx.fillRect(-p.size / 2, -p.size / 6, p.size, p.size / 3);
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      }
      ctx.restore();
    }
    if (particles.length) raf = requestAnimationFrame(draw);
    else last = 0;
  };

  return {
    fire(o) {
      if (prefersReduced()) return false;
      if (!ctx) {
        try {
          ctx = canvas.getContext("2d");
        } catch {
          ctx = null;
        }
        if (!ctx) return false;
      }
      size();
      const merged = resolveOptions({
        ...defaults,
        ...o,
        origin: o?.origin ?? defaults.origin,
      });
      particles.push(
        ...createParticles(merged, w, h).map((p) => ({
          p,
          gravity: merged.gravity,
          decay: merged.decay,
        })),
      );
      if (!raf) raf = requestAnimationFrame(draw);
      return true;
    },
    clear() {
      particles = [];
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    },
    destroy() {
      particles = [];
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

export interface ConfettiHandle {
  /** 発射する（reduced-motion や canvas が無い環境では false） */
  fire: (options?: FireOptions) => boolean;
  clear: () => void;
}

export interface ConfettiProps {
  /** 既定の発射オプション */
  options?: FireOptions;
  /** 表示直後に 1 回発射する */
  autoFire?: boolean;
  /** true で画面全体（fixed）、false で親要素いっぱい（absolute。親に relative が必要） */
  global?: boolean;
  className?: string;
}

/** 親要素（または画面全体）に重ねる紙吹雪 canvas。ref.fire() で発射する */
export const Confetti = forwardRef<ConfettiHandle, ConfettiProps>(
  function Confetti(
    { options, autoFire = false, global = false, className = "" },
    ref,
  ) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const engineRef = useRef<Engine | null>(null);
    const optionsRef = useRef(options);
    optionsRef.current = options;

    const engine = useCallback(() => {
      if (!engineRef.current && canvasRef.current)
        engineRef.current = createEngine(
          canvasRef.current,
          optionsRef.current ?? {},
        );
      return engineRef.current;
    }, []);

    useImperativeHandle(ref, () => ({
      fire: (o) => engine()?.fire({ ...optionsRef.current, ...o }) ?? false,
      clear: () => engine()?.clear(),
    }));

    useEffect(() => {
      let raf = 0;
      if (autoFire)
        raf = requestAnimationFrame(() => engine()?.fire(optionsRef.current));
      return () => {
        cancelAnimationFrame(raf);
        engineRef.current?.destroy();
        engineRef.current = null;
      };
    }, [autoFire, engine]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={[
          global ? "fixed z-[9999]" : "absolute",
          "pointer-events-none inset-0 h-full w-full",
          className,
        ].join(" ")}
      />
    );
  },
);

/** 画面全体の紙吹雪を発射する関数を返す（canvas は初回発射時に body へ足し、破棄時に外す） */
export function useConfetti(defaults: FireOptions = {}) {
  const engineRef = useRef<Engine | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  useEffect(
    () => () => {
      engineRef.current?.destroy();
      canvasRef.current?.remove();
      engineRef.current = null;
      canvasRef.current = null;
    },
    [],
  );

  const ensure = useCallback(() => {
    if (typeof document === "undefined") return null;
    if (!engineRef.current) {
      const c = document.createElement("canvas");
      c.setAttribute("aria-hidden", "true");
      c.style.cssText =
        "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999";
      document.body.appendChild(c);
      canvasRef.current = c;
      engineRef.current = createEngine(c, {});
    }
    return engineRef.current;
  }, []);

  const fire = useCallback(
    (o: FireOptions = {}) => {
      if (prefersReduced()) return false;
      return ensure()?.fire({ ...defaultsRef.current, ...o }) ?? false;
    },
    [ensure],
  );

  const fireFromElement = useCallback(
    (el: Element, o: FireOptions = {}) => {
      if (typeof window === "undefined") return false;
      const origin = originFromRect(el.getBoundingClientRect(), {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      return fire({ ...o, origin });
    },
    [fire],
  );

  const clear = useCallback(() => engineRef.current?.clear(), []);
  return { fire, fireFromElement, clear };
}

export interface ConfettiButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  options?: FireOptions;
}

/** 押すとボタンの位置から紙吹雪が噴き出すボタン */
export function ConfettiButton({
  options,
  onClick,
  className = "",
  type = "button",
  children,
  ...rest
}: ConfettiButtonProps) {
  const { fireFromElement } = useConfetti(options);
  const handle = (e: MouseEvent<HTMLButtonElement>) => {
    fireFromElement(e.currentTarget);
    onClick?.(e);
  };
  return (
    <button type={type} onClick={handle} className={className} {...rest}>
      {children}
    </button>
  );
}
