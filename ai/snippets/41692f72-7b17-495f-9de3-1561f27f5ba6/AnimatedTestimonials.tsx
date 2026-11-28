/**
 * AnimatedTestimonials — 写真が重なって入れ替わる、推薦文（お客様の声）のカルーセル
 *
 * 設計参考: Aceternity UI Animated Testimonials
 * - 写真は重ねて置き、今の 1 枚だけを手前・正面に、ほかは決まった角度（stackRotation）で奥に傾けて並べる（乱数を使わず SSR と一致）
 * - 前へ・次へボタン（本物の <button>）と ← → キーで切り替え、端では反対側へ回る（wrapIndex）
 * - 自動再生はホバー・フォーカス中に一時停止し、停止ボタンでも止まる。前後の操作をしたら自動再生をやめる（WCAG 2.2.2）
 * - 文面は自動再生中は aria-live="off"、手で切り替えたときは polite で読み上げる。奥の写真は aria-hidden
 * - prefers-reduced-motion では自動再生せず、写真の傾き・移動の遷移を切る
 */

import { KeyboardEvent, useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface Testimonial {
  quote: string;
  name: string;
  designation: string;
  /** 写真の URL（data URI 可） */
  src: string;
}

/** 0〜n-1 に収める（負の数も反対側へ回る） */
export const wrapIndex = (i: number, n: number) =>
  n > 0 ? ((i % n) + n) % n : 0;

/** i 番目の写真の決まった傾き（-10〜10 度の範囲で毎回同じ値） */
export const stackRotation = (i: number) => ((((i * 37) % 21) + 21) % 21) - 10;

export interface AnimatedTestimonialsProps {
  testimonials: Testimonial[];
  autoplay?: boolean;
  /** 自動再生の間隔（ミリ秒） */
  interval?: number;
  className?: string;
  "aria-label"?: string;
}

export function AnimatedTestimonials({
  testimonials,
  autoplay = false,
  interval = 5000,
  className,
  "aria-label": ariaLabel = "お客様の声",
}: AnimatedTestimonialsProps) {
  const n = testimonials.length;
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(autoplay);
  const [hold, setHold] = useState(false);
  const [manual, setManual] = useState(false);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const running = playing && !hold && !reduced && n > 1;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(
      () => setActive((a) => wrapIndex(a + 1, n)),
      interval,
    );
    return () => window.clearInterval(t);
  }, [running, interval, n]);

  if (!n) return null;
  const go = (delta: number) => {
    setManual(true);
    setPlaying(false);
    setActive((a) => wrapIndex(a + delta, n));
  };
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    }
  };
  const t = testimonials[active];
  const btn =
    "flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500";

  return (
    <section
      aria-roledescription="カルーセル"
      aria-label={ariaLabel}
      onKeyDown={onKey}
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setHold(false);
      }}
      className={cx(
        "mx-auto grid max-w-3xl items-center gap-10 p-4 md:grid-cols-2",
        className,
      )}
    >
      <style>{`@keyframes atest-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}`}</style>
      <div className="relative mx-auto h-72 w-full max-w-xs">
        {testimonials.map((item, i) => {
          const isActive = i === active;
          return (
            <img
              key={`${item.name}-${i}`}
              src={item.src}
              alt={isActive ? item.name : ""}
              aria-hidden={isActive ? undefined : true}
              draggable={false}
              className="absolute inset-0 h-full w-full rounded-3xl object-cover shadow-lg transition-all duration-500 ease-out motion-reduce:transition-none"
              style={{
                transform: isActive
                  ? "rotate(0deg) scale(1) translateY(0)"
                  : `rotate(${reduced ? 0 : stackRotation(i)}deg) scale(.92) translateY(${reduced ? 0 : 8}px)`,
                opacity: isActive ? 1 : 0.6,
                zIndex: isActive ? n + 1 : n - Math.abs(i - active),
              }}
            />
          );
        })}
      </div>
      <div className="flex flex-col justify-between">
        <div
          aria-live={manual ? "polite" : "off"}
          aria-atomic="true"
          key={active}
          className="motion-safe:animate-[atest-in_.4s_ease-out]"
        >
          <blockquote className="m-0 text-lg leading-relaxed text-slate-700">
            「{t.quote}」
          </blockquote>
          <p className="mt-4 font-bold text-slate-900">{t.name}</p>
          <p className="text-sm text-slate-500">{t.designation}</p>
          <p className="sr-only">
            {active + 1} 件目 / 全 {n} 件
          </p>
        </div>
        <div className="mt-8 flex items-center gap-3">
          <button
            type="button"
            aria-label="前の声"
            onClick={() => go(-1)}
            className={btn}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="次の声"
            onClick={() => go(1)}
            className={btn}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
          {autoplay && !reduced && (
            <button
              type="button"
              aria-pressed={!playing}
              onClick={() => setPlaying((p) => !p)}
              className="ml-2 rounded-md px-2 py-1 text-xs text-slate-600 underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              {playing ? "自動再生を停止" : "自動再生を再開"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
