/**
 * CoolMode — 子要素をクリック・長押しすると、押した位置から粒子やアイコンが飛び散る
 *
 * 設計参考: Magic UI Cool Mode
 * - 子要素（ボタン等）を包み、pointerdown で一度に count 個、押している間は holdInterval ごとに追加で飛ばす
 * - 粒子は画面全体の fixed レイヤー（aria-hidden・pointer-events なし）に DOM で置き、rAF で動かす。破棄時にレイヤーごと外す
 * - Enter / Space でも要素の中央から飛ばす（キーボード操作でも同じ見た目）。粒子は上限 maxParticles まで
 * - 粒子の生成と 1 フレームの移動は純粋関数（spawnCoolParticles / stepCoolParticle）
 * - prefers-reduced-motion では粒子を出さない（子要素のクリック自体はそのまま動く）
 */

import {
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  useEffect,
  useRef,
} from "react";

export interface CoolModeOptions {
  /** 粒子の中身。文字・絵文字（配列なら順に）、"circle" で色付きの丸 */
  particle?: string | string[];
  /** 1 回に飛ばす数 */
  count?: number;
  /** 大きさ（px） */
  size?: number;
  /** 初速（px / フレーム） */
  speed?: number;
  gravity?: number;
  /** 寿命（フレーム） */
  ttl?: number;
  colors?: string[];
  /** 長押し中の追加間隔（ms） */
  holdInterval?: number;
  maxParticles?: number;
}

export interface CoolParticle {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  spin: number;
  life: number;
  ttl: number;
  /** null なら色付きの丸 */
  content: string | null;
  color: string;
}

const DEFAULTS = {
  particle: "circle" as string | string[],
  count: 8,
  size: 14,
  speed: 6,
  gravity: 0.25,
  ttl: 60,
  colors: ["#f43f5e", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"],
  holdInterval: 90,
  maxParticles: 150,
};

/** 押した位置から count 個の粒子を作る（上向きに扇状に広がる） */
export function spawnCoolParticles(
  x: number,
  y: number,
  options: CoolModeOptions = {},
  rand: () => number = Math.random,
  startId = 0,
): CoolParticle[] {
  const o = { ...DEFAULTS, ...options };
  const contents = Array.isArray(o.particle) ? o.particle : [o.particle];
  return Array.from({ length: Math.max(0, o.count) }, (_, i) => {
    const angle = -Math.PI / 2 + (rand() - 0.5) * Math.PI * 1.1;
    const v = o.speed * (0.6 + rand() * 0.6);
    const c = contents[(startId + i) % contents.length] ?? "circle";
    return {
      id: startId + i,
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      size: o.size * (0.6 + rand() * 0.6),
      rotation: rand() * 360,
      spin: (rand() - 0.5) * 12,
      life: 0,
      ttl: o.ttl * (0.8 + rand() * 0.4),
      content: c === "circle" ? null : c,
      color:
        o.colors[Math.floor(rand() * o.colors.length) % o.colors.length] ??
        "#f43f5e",
    };
  });
}

/** 粒子を frames フレームぶん進める（新しい値を返す） */
export function stepCoolParticle(
  p: CoolParticle,
  frames: number,
  gravity = DEFAULTS.gravity,
): CoolParticle {
  const vy = p.vy + gravity * frames;
  return {
    ...p,
    x: p.x + p.vx * frames,
    y: p.y + vy * frames,
    vy,
    rotation: p.rotation + p.spin * frames,
    life: p.life + frames,
  };
}

/** 寿命に対する不透明度（後半で薄れる） */
export function coolOpacity(p: Pick<CoolParticle, "life" | "ttl">): number {
  const t = p.ttl > 0 ? p.life / p.ttl : 1;
  return t >= 1 ? 0 : t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
}

const prefersReduced = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface CoolModeProps {
  children: ReactNode;
  options?: CoolModeOptions;
  disabled?: boolean;
  className?: string;
}

interface Live {
  p: CoolParticle;
  el: HTMLSpanElement;
}

export function CoolMode({
  children,
  options,
  disabled = false,
  className = "",
}: CoolModeProps) {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const layerRef = useRef<HTMLDivElement | null>(null);
  const liveRef = useRef<Live[]>([]);
  const rafRef = useRef(0);
  const lastRef = useRef(0);
  const holdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pointRef = useRef({ x: 0, y: 0 });
  const idRef = useRef(0);

  const stopHold = () => {
    if (holdRef.current) clearInterval(holdRef.current);
    holdRef.current = null;
  };

  useEffect(
    () => () => {
      stopHold();
      cancelAnimationFrame(rafRef.current);
      layerRef.current?.remove();
      layerRef.current = null;
      liveRef.current = [];
    },
    [],
  );

  const tick = (now: number) => {
    rafRef.current = 0;
    const frames = lastRef.current
      ? Math.min(4, (now - lastRef.current) / 16.67)
      : 1;
    lastRef.current = now;
    const gravity = optionsRef.current?.gravity ?? DEFAULTS.gravity;
    liveRef.current = liveRef.current.filter((l) => {
      l.p = stepCoolParticle(l.p, frames, gravity);
      const alpha = coolOpacity(l.p);
      if (alpha <= 0) {
        l.el.remove();
        return false;
      }
      l.el.style.transform = `translate(${l.p.x - l.p.size / 2}px, ${l.p.y - l.p.size / 2}px) rotate(${l.p.rotation}deg)`;
      l.el.style.opacity = String(alpha);
      return true;
    });
    if (liveRef.current.length) rafRef.current = requestAnimationFrame(tick);
    else lastRef.current = 0;
  };

  const burst = (x: number, y: number) => {
    if (disabled || prefersReduced() || typeof document === "undefined") return;
    if (!layerRef.current) {
      const layer = document.createElement("div");
      layer.setAttribute("aria-hidden", "true");
      layer.style.cssText =
        "position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:9999";
      document.body.appendChild(layer);
      layerRef.current = layer;
    }
    const layer = layerRef.current;
    const max = optionsRef.current?.maxParticles ?? DEFAULTS.maxParticles;
    const fresh = spawnCoolParticles(
      x,
      y,
      optionsRef.current,
      Math.random,
      idRef.current,
    );
    idRef.current += fresh.length;
    for (const p of fresh) {
      if (liveRef.current.length >= max) {
        liveRef.current.shift()?.el.remove();
      }
      const el = document.createElement("span");
      el.style.cssText = `position:absolute;left:0;top:0;width:${p.size}px;height:${p.size}px;display:flex;align-items:center;justify-content:center;line-height:1;will-change:transform`;
      if (p.content === null) {
        el.style.borderRadius = "9999px";
        el.style.background = p.color;
      } else {
        el.textContent = p.content;
        el.style.fontSize = `${p.size}px`;
      }
      el.style.transform = `translate(${p.x - p.size / 2}px, ${p.y - p.size / 2}px)`;
      layer.appendChild(el);
      liveRef.current.push({ p, el });
    }
    if (!rafRef.current) rafRef.current = requestAnimationFrame(tick);
  };

  const onPointerDown = (e: PointerEvent<HTMLSpanElement>) => {
    if (e.button > 0) return;
    pointRef.current = { x: e.clientX, y: e.clientY };
    burst(e.clientX, e.clientY);
    stopHold();
    if (!disabled && !prefersReduced()) {
      holdRef.current = setInterval(
        () => burst(pointRef.current.x, pointRef.current.y),
        optionsRef.current?.holdInterval ?? DEFAULTS.holdInterval,
      );
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLSpanElement>) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const r = (e.target as HTMLElement).getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2);
  };

  return (
    <span
      data-cool-mode=""
      className={["inline-block", className].join(" ")}
      onPointerDown={onPointerDown}
      onPointerMove={(e) => {
        pointRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onKeyDown={onKeyDown}
    >
      {children}
    </span>
  );
}
