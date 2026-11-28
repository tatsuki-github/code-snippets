/**
 * AnimatedPin — ホバーするとカードが 3D に奥へ倒れ、上に光るピンとラベルが立つリンクカード
 *
 * 設計参考: Aceternity UI 3D Animated Pin
 * - 全体が 1 つのリンク（href あり）か要素。ホバーと同じ変化をキーボードフォーカス（focus-visible / focus-within）でも出す
 * - 倒れ具合は純粋関数 pinTransform で決める（ふだんは水平、注目中は rotateX で奥へ倒して少し縮める）
 * - ピンの線・波紋・ラベルは aria-hidden の飾り。リンクの名前は title（ラベル）と中身から付く
 * - タッチ端末では倒さずに読める（中身は常に表示）。prefers-reduced-motion では倒れ・波紋を止める
 */

import { ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 注目中かどうかでカードの transform を返す */
export const pinTransform = (active: boolean, tilt = 40) =>
  active ? `rotateX(${tilt}deg) scale(0.85)` : "rotateX(0deg) scale(1)";

export interface AnimatedPinProps {
  /** ピンの上に出るラベル */
  title: string;
  href?: string;
  children: ReactNode;
  className?: string;
  /** 倒れる角度（度） */
  tilt?: number;
}

export function AnimatedPin({
  title,
  href,
  children,
  className,
  tilt = 40,
}: AnimatedPinProps) {
  const css = `
[data-apin-card]{transform:${pinTransform(false, tilt)}}
@keyframes apin-ring{0%{transform:translate(-50%,-50%) scale(0);opacity:0}15%{opacity:1}100%{transform:translate(-50%,-50%) scale(1);opacity:0}}
[data-apin]:hover [data-apin-card],[data-apin]:focus-visible [data-apin-card],[data-apin]:focus-within [data-apin-card]{transform:${pinTransform(true, tilt)}}
[data-apin]:hover [data-apin-pin],[data-apin]:focus-visible [data-apin-pin],[data-apin]:focus-within [data-apin-pin]{opacity:1}
@media (hover: none){[data-apin] [data-apin-card]{transform:none!important}}
@media (prefers-reduced-motion: reduce){[data-apin] [data-apin-card]{transform:none!important;transition:none!important}[data-apin-ring]{animation:none!important;display:none}}`;
  const props = {
    "data-apin": "",
    className: cx(
      "group relative inline-block rounded-2xl pt-28 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-4",
      className,
    ),
  };
  const inner = (
    <>
      <span
        aria-hidden="true"
        data-apin-pin=""
        className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-60 flex-col items-center opacity-0 transition-opacity duration-300 motion-reduce:transition-none"
      >
        <span className="rounded-full bg-slate-950 px-4 py-1 text-xs font-semibold text-white ring-1 ring-white/20">
          {title}
        </span>
        <span className="h-20 w-px bg-gradient-to-b from-transparent via-cyan-400 to-cyan-500" />
        <span className="relative h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_10px_4px_rgba(34,211,238,.6)]">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              data-apin-ring=""
              className="absolute left-1/2 top-1/2 h-40 w-40 rounded-full bg-sky-500/10 shadow-[0_8px_16px_rgba(0,0,0,.4)]"
              style={{
                transform: "translate(-50%,-50%) scale(0)",
                animation: `apin-ring 4s linear ${i * 1.3}s infinite`,
              }}
            />
          ))}
        </span>
      </span>
      <span className="block" style={{ perspective: 1000 }}>
        <span
          data-apin-card=""
          className="relative z-10 block overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 p-4 text-white shadow-xl transition-transform duration-500 ease-out"
          style={{ transformOrigin: "50% 100%" }}
        >
          <span className="sr-only">{title}：</span>
          {children}
        </span>
      </span>
    </>
  );
  return (
    <>
      <style>{css}</style>
      {href ? (
        <a href={href} {...props}>
          {inner}
        </a>
      ) : (
        <div {...props}>{inner}</div>
      )}
    </>
  );
}
