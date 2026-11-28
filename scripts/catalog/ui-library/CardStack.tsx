/**
 * CardStack — 重なったカードの束 2 種（CardStack: 一定間隔で一番上が後ろへ回る / StackedCards: 押すと次のカードへ）
 *
 * 設計参考: Aceternity UI Card Stack, daisyUI Stack
 * - 並びの入れ替えは純粋関数 rotateStack（先頭を末尾へ）、重なりの見た目は stackOffset（奥ほど下にずれて小さく）で決める
 * - CardStack の自動送りは、ホバー・フォーカス中と一時停止ボタンで止まる（WCAG 2.2.2）。prefers-reduced-motion では自動送りしない
 * - StackedCards は一番上のカードが本物の <button>。押す・Enter / Space で次へ送り、「n 枚目 / 全 m 枚」を aria-live で伝える
 * - 奥のカードは aria-hidden（読み上げは一番上の 1 枚だけ）。タイマーは破棄時に止める
 */

import { ReactNode, useEffect, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 先頭を末尾へ回した新しい配列（steps 回） */
export function rotateStack<T>(list: readonly T[], steps = 1): T[] {
  const n = list.length;
  if (!n) return [];
  const k = ((steps % n) + n) % n;
  return [...list.slice(k), ...list.slice(0, k)];
}

/** 上から depth 枚目のずれ（px）と縮小率 */
export const stackOffset = (depth: number, gap = 10, scaleStep = 0.06) => ({
  y: depth * gap,
  scale: Math.max(0.5, 1 - depth * scaleStep),
});

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq =
      typeof window !== "undefined" && window.matchMedia
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    on();
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

export interface StackCardItem {
  id: string | number;
  content: ReactNode;
  /** 補足（名前・肩書きなど） */
  footer?: ReactNode;
}

export interface CardStackProps {
  items: StackCardItem[];
  /** 送る間隔（ミリ秒） */
  interval?: number;
  /** 見せる枚数 */
  visible?: number;
  className?: string;
  "aria-label"?: string;
}

/** 一定間隔で一番上のカードが一番後ろへ回る束 */
export function CardStack({
  items,
  interval = 5000,
  visible = 3,
  className,
  "aria-label": ariaLabel = "カード",
}: CardStackProps) {
  const [order, setOrder] = useState(items);
  const [hold, setHold] = useState(false);
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  useEffect(() => setOrder(items), [items]);
  useEffect(() => {
    if (hold || paused || reduced || interval <= 0 || items.length < 2) return;
    const t = window.setInterval(
      () => setOrder((o) => rotateStack(o)),
      interval,
    );
    return () => window.clearInterval(t);
  }, [hold, paused, reduced, interval, items.length]);

  const shown = order.slice(0, Math.max(1, visible));
  return (
    <section
      aria-roledescription="カードの束"
      aria-label={ariaLabel}
      className={cx("relative", className)}
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setHold(false);
      }}
    >
      <div className="relative h-52 w-full max-w-sm">
        {shown.map((it, depth) => {
          const o = stackOffset(depth);
          return (
            <div
              key={it.id}
              aria-hidden={depth > 0 || undefined}
              className="absolute inset-x-0 top-0 h-48 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg transition-transform duration-500 ease-out motion-reduce:transition-none"
              style={{
                transform: `translateY(${o.y}px) scale(${o.scale})`,
                transformOrigin: "top center",
                zIndex: shown.length - depth,
              }}
            >
              <div className="text-sm leading-relaxed text-slate-700">
                {it.content}
              </div>
              {it.footer && (
                <div className="mt-4 text-xs text-slate-500">{it.footer}</div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex gap-2">
        <button
          type="button"
          onClick={() => setOrder((o) => rotateStack(o))}
          className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          次のカード
        </button>
        {!reduced && (
          <button
            type="button"
            aria-pressed={paused}
            onClick={() => setPaused((p) => !p)}
            className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            {paused ? "自動送りを再開" : "自動送りを停止"}
          </button>
        )}
      </div>
    </section>
  );
}

export interface StackedCardsProps {
  items: StackCardItem[];
  className?: string;
  "aria-label"?: string;
  onChange?: (index: number) => void;
}

/** 重ねたカードの一番上を押すと、次のカードが一番上に来る束 */
export function StackedCards({
  items,
  className,
  "aria-label": ariaLabel = "カード",
  onChange,
}: StackedCardsProps) {
  const [index, setIndex] = useState(0);
  const n = items.length;
  if (!n) return null;
  const order = rotateStack(items, index);
  const next = () => {
    const i = (index + 1) % n;
    setIndex(i);
    onChange?.(i);
  };
  return (
    <div className={cx("relative", className)}>
      <div className="relative grid h-56 w-64">
        {order
          .slice(0, 3)
          .map((it, depth) => {
            const o = stackOffset(depth, 8, 0.05);
            const style = {
              transform: `translateY(${o.y}px) scale(${o.scale})`,
              zIndex: 3 - depth,
              gridArea: "1 / 1",
            } as const;
            const cls =
              "h-48 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-md transition-transform duration-300 ease-out motion-reduce:transition-none";
            return depth === 0 ? (
              <button
                key={it.id}
                type="button"
                onClick={next}
                aria-label={`次のカードへ（${index + 1} 枚目 / 全 ${n} 枚）`}
                className={cx(
                  cls,
                  "cursor-pointer hover:-translate-y-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
                )}
                style={style}
              >
                <span className="block text-sm leading-relaxed text-slate-700">
                  {it.content}
                </span>
                {it.footer && (
                  <span className="mt-4 block text-xs text-slate-500">
                    {it.footer}
                  </span>
                )}
              </button>
            ) : (
              <div key={it.id} aria-hidden="true" className={cls} style={style}>
                <div className="text-sm leading-relaxed text-slate-700">
                  {it.content}
                </div>
              </div>
            );
          })
          .reverse()}
      </div>
      <p
        role="status"
        aria-live="polite"
        className="mt-2 text-center text-xs text-slate-500"
      >
        <span className="sr-only">{ariaLabel}：</span>
        {index + 1} / {n}
      </p>
    </div>
  );
}
