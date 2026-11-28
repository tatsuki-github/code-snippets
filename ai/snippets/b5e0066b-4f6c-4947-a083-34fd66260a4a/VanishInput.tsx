/**
 * VanishInput — 入れ替わるプレースホルダーと、送信すると文字が粒になって消える入力欄
 *
 * 設計参考: Aceternity Placeholders And Vanish Input
 * - プレースホルダーは一定間隔で次の候補へ（下から上へ入れ替え）。読み上げ用には aria-label を固定で持つ
 * - 送信時に文字を canvas に描いてピクセルを粒（particlesFromPixels）にし、rAF で右へ散らしながら消す
 * - canvas の getContext は rAF の中で try/catch して呼ぶ（SSR・テスト環境で落ちない）。破棄時に rAF・タイマーを解放
 * - prefers-reduced-motion ではプレースホルダーを固定し、粒の演出なしで即座に空にする
 */

import { FormEvent, useEffect, useRef, useState } from "react";

export interface Particle {
  x: number;
  y: number;
  r: number;
  color: string;
}

/** 次のプレースホルダーの番号 */
export const nextPlaceholderIndex = (i: number, n: number) =>
  n > 0 ? (i + 1) % n : 0;

/** RGBA の画素列から、不透明な点を step 間隔で拾って粒にする */
export function particlesFromPixels(
  data: ArrayLike<number>,
  width: number,
  height: number,
  step = 2,
): Particle[] {
  const out: Particle[] = [];
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (data[i + 3] > 128)
        out.push({
          x,
          y,
          r: 1,
          color: `rgba(${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3] / 255})`,
        });
    }
  }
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

interface VanishInputProps {
  placeholders: string[];
  /** 読み上げ名 */
  label?: string;
  interval?: number;
  onChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  className?: string;
}

export function VanishInput({
  placeholders,
  label = "質問を入力",
  interval = 3000,
  onChange,
  onSubmit,
  className = "",
}: VanishInputProps) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState("");
  const [index, setIndex] = useState(0);
  const [animating, setAnimating] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const raf = useRef(0);

  useEffect(() => {
    if (reduced || placeholders.length < 2) return;
    const t = setInterval(
      () => setIndex((i) => nextPlaceholderIndex(i, placeholders.length)),
      interval,
    );
    return () => clearInterval(t);
  }, [reduced, placeholders.length, interval]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const vanish = (text: string) => {
    const finish = () => {
      setValue("");
      setAnimating(false);
    };
    if (reduced) return finish();
    setAnimating(true);
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const input = inputRef.current;
      let ctx: CanvasRenderingContext2D | null = null;
      try {
        ctx = canvas ? canvas.getContext("2d") : null;
      } catch {
        ctx = null;
      }
      if (!canvas || !ctx || !input) return finish();
      const W = 800;
      const H = 100;
      canvas.width = W;
      canvas.height = H;
      ctx.clearRect(0, 0, W, H);
      const style = getComputedStyle(input);
      const fontSize = parseFloat(style.fontSize) || 16;
      ctx.font = `${fontSize * 2}px ${style.fontFamily || "sans-serif"}`;
      ctx.fillStyle = "#0f172a";
      ctx.fillText(text, 32, 54);
      let particles: (Particle & { vx: number; vy: number; life: number })[];
      try {
        particles = particlesFromPixels(
          ctx.getImageData(0, 0, W, H).data,
          W,
          H,
          2,
        ).map((p) => ({ ...p, vx: 0, vy: 0, life: 1 }));
      } catch {
        return finish();
      }
      const maxX = particles.reduce((m, p) => Math.max(m, p.x), 0);
      let front = maxX; // 右端から順に散らす
      const tick = () => {
        if (!ctx) return;
        front -= 14;
        ctx.clearRect(0, 0, W, H);
        let alive = 0;
        for (const p of particles) {
          if (p.x > front) {
            p.vx += Math.random() * 1.2;
            p.vy += (Math.random() - 0.5) * 1.2;
            p.life -= 0.04 + Math.random() * 0.03;
          }
          if (p.life <= 0) continue;
          alive++;
          ctx.globalAlpha = p.life;
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x + p.vx, p.y + p.vy, p.r * 2, p.r * 2);
        }
        ctx.globalAlpha = 1;
        if (alive > 0 && front > -200)
          raf.current = requestAnimationFrame(tick);
        else {
          ctx.clearRect(0, 0, W, H);
          finish();
        }
      };
      setValue("");
      raf.current = requestAnimationFrame(tick);
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const text = value.trim();
    if (!text || animating) return;
    onSubmit?.(text);
    vanish(value);
  };
  const ph = placeholders[index] ?? "";

  return (
    <form
      onSubmit={submit}
      className={[
        "relative mx-auto flex h-12 w-full max-w-xl items-center overflow-hidden rounded-full border border-slate-200 bg-white shadow-sm",
        className,
      ].join(" ")}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={[
          "pointer-events-none absolute left-2 top-[10%] origin-top-left scale-50",
          animating ? "opacity-100" : "opacity-0",
        ].join(" ")}
        style={{ width: 800, height: 100 }}
      />
      <input
        ref={inputRef}
        type="text"
        aria-label={label}
        value={value}
        readOnly={animating}
        onChange={(e) => {
          setValue(e.target.value);
          onChange?.(e.target.value);
        }}
        className={[
          "relative z-10 h-full w-full bg-transparent pl-5 pr-14 text-base text-slate-900 focus:outline-none",
          animating ? "text-transparent" : "",
        ].join(" ")}
      />
      {!value && !animating && (
        <span
          key={index}
          aria-hidden="true"
          className="pointer-events-none absolute left-5 truncate pr-14 text-base text-slate-400"
          style={{
            animation: reduced ? undefined : "vanish-ph 400ms ease-out",
          }}
        >
          {ph}
        </span>
      )}
      <button
        type="submit"
        aria-label="送信"
        disabled={!value.trim() || animating}
        className="absolute right-2 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white transition-colors disabled:bg-slate-200 disabled:text-slate-400"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        >
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
      <style>{`@keyframes vanish-ph{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}`}</style>
    </form>
  );
}
