/**
 * TextRevealCard — カードの上をなぞると、なぞった位置まで別の文字が現れるカード
 *
 * 設計参考: Aceternity Text Reveal Card
 * - 下の文字の上に別の文字を重ね、clip-path: inset() でポインタの位置（%: revealPercent）より左だけを見せる。境目に光る縦線を出す
 * - ポインタが離れると 0% に戻る。キーボードでも使えるよう、なぞる領域は role="slider"（←→ で 10% ずつ、Home / End で端へ: keyStep）
 * - 重ねた文字は aria-hidden。読み上げは「元の文字（なぞると 別の文字）」を sr-only で 1 回だけ読ませ、スライダーの値の文でも今見えている文字を伝える
 * - prefers-reduced-motion では戻るときのアニメーションをせずに瞬時に切り替える
 */

import {
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  useEffect,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** ポインタの横位置を要素の幅に対する %（0〜100） */
export function revealPercent(
  clientX: number,
  left: number,
  width: number,
): number {
  if (width <= 0) return 0;
  return Math.max(0, Math.min(100, ((clientX - left) / width) * 100));
}

/** キー操作での次の値（対象外のキーは null） */
export function keyStep(
  percent: number,
  key: string,
  step = 10,
): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return Math.min(100, percent + step);
    case "ArrowLeft":
    case "ArrowDown":
      return Math.max(0, percent - step);
    case "PageUp":
      return Math.min(100, percent + step * 3);
    case "PageDown":
      return Math.max(0, percent - step * 3);
    case "Home":
      return 0;
    case "End":
      return 100;
    default:
      return null;
  }
}

export interface TextRevealCardProps {
  text: string;
  revealText: string;
  title?: ReactNode;
  description?: ReactNode;
  className?: string;
}

export function TextRevealCard({
  text,
  revealText,
  title,
  description,
  className,
}: TextRevealCardProps) {
  const reduced = useReducedMotion();
  const [percent, setPercent] = useState(0);
  const [dragging, setDragging] = useState(false);

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setDragging(true);
    setPercent(revealPercent(e.clientX, r.left, r.width));
  };
  const onLeave = () => {
    setDragging(false);
    setPercent(0);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const next = keyStep(percent, e.key);
    if (next === null) return;
    e.preventDefault();
    setPercent(next);
  };

  const ease =
    reduced || dragging
      ? undefined
      : "clip-path 0.4s ease-out, left 0.4s ease-out, opacity 0.4s";
  const showing = percent >= 50 ? revealText : text;
  return (
    <div
      className={cx(
        "w-full max-w-xl rounded-2xl border border-white/10 bg-slate-900 p-8 text-white shadow-xl",
        className,
      )}
    >
      {title && <h3 className="mb-1 text-lg font-semibold">{title}</h3>}
      {description && (
        <p className="mb-6 text-sm text-slate-400">{description}</p>
      )}
      <span className="sr-only">{`${text}（なぞると「${revealText}」）`}</span>
      <div
        role="slider"
        tabIndex={0}
        aria-label="なぞって文字を表示"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
        aria-valuetext={`${Math.round(percent)}%：${showing}`}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onKeyDown={onKeyDown}
        onBlur={() => setPercent(0)}
        className="relative flex h-32 cursor-ew-resize touch-none select-none items-center overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
      >
        <span
          aria-hidden="true"
          className="whitespace-nowrap text-4xl font-bold text-slate-600"
        >
          {text}
        </span>
        <span
          aria-hidden="true"
          data-testid="reveal-layer"
          className="absolute inset-0 flex items-center bg-slate-900"
          style={{
            clipPath: `inset(0 ${(100 - percent).toFixed(2)}% 0 0)`,
            transition: ease,
          }}
        >
          <span className="whitespace-nowrap bg-gradient-to-b from-white to-slate-300 bg-clip-text text-4xl font-bold text-transparent">
            {revealText}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-0 h-full w-[2px] bg-gradient-to-b from-transparent via-indigo-400 to-transparent"
          style={{
            left: `${percent}%`,
            opacity: percent > 0 && percent < 100 ? 1 : 0,
            transition: ease,
          }}
        />
      </div>
    </div>
  );
}
