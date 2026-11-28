/**
 * LayoutGrid — 大小のカードを並べたグリッドで、押したカードがグリッド全体に広がって詳細を見せる
 *
 * 設計参考: Aceternity UI Layout Grid
 * - 各カードは本物の <button>（aria-expanded）。押すと、そのカードの画像と詳細がグリッドいっぱいに広がる（portal なし）
 * - 広がった詳細は Esc・閉じるボタン・背景のクリックで閉じ、押したカードへフォーカスを戻す。開閉は純粋関数 toggleSelection
 * - 大きさの違いは cards[].className（col-span / row-span）で指定する
 * - 広がるときの拡大は CSS アニメーション。prefers-reduced-motion では拡大せずに表示する
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface LayoutGridCard {
  id: string | number;
  title: string;
  /** グリッド上の大きさ（例: "md:col-span-2"） */
  className?: string;
  /** サムネイル画像の URL（data URI 可） */
  thumbnail: string;
  content: ReactNode;
}

/** 同じカードをもう一度押したら閉じる、別のカードなら切り替える */
export const toggleSelection = <T,>(current: T | null, id: T): T | null =>
  current === id ? null : id;

export interface LayoutGridProps {
  cards: LayoutGridCard[];
  className?: string;
  "aria-label"?: string;
}

export function LayoutGrid({
  cards,
  className,
  "aria-label": ariaLabel,
}: LayoutGridProps) {
  const [selected, setSelected] = useState<LayoutGridCard["id"] | null>(null);
  const triggers = useRef(new Map<LayoutGridCard["id"], HTMLButtonElement>());
  const last = useRef<LayoutGridCard["id"] | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  const open = cards.find((c) => c.id === selected) ?? null;

  useEffect(() => {
    if (selected === null) {
      if (last.current !== null) triggers.current.get(last.current)?.focus();
      last.current = null;
      return;
    }
    last.current = selected;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected]);

  return (
    <div className={cx("relative", className)}>
      <style>{`@keyframes lgrid-in{from{opacity:0;transform:scale(.9)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[data-lgrid-anim]{animation:none!important}}`}</style>
      <ul
        aria-label={ariaLabel}
        className="grid list-none auto-rows-[12rem] grid-cols-1 gap-4 p-0 md:grid-cols-3"
      >
        {cards.map((c) => (
          <li key={c.id} className={c.className}>
            <button
              type="button"
              aria-expanded={selected === c.id}
              aria-controls={selected === c.id ? `${id}-panel` : undefined}
              ref={(el) => {
                if (el) triggers.current.set(c.id, el);
                else triggers.current.delete(c.id);
              }}
              onClick={() => setSelected((s) => toggleSelection(s, c.id))}
              className="group relative h-full w-full overflow-hidden rounded-xl bg-slate-200 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
            >
              <img
                src={c.thumbnail}
                alt=""
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
                draggable={false}
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 font-semibold text-white">
                {c.title}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 z-40 rounded-xl bg-black/40"
            onMouseDown={() => setSelected(null)}
          />
          <div
            id={`${id}-panel`}
            role="dialog"
            aria-labelledby={`${id}-title`}
            data-lgrid-anim=""
            className="absolute inset-2 z-50 overflow-hidden rounded-2xl shadow-2xl md:inset-6"
            style={{ animation: "lgrid-in .3s ease-out" }}
          >
            <img
              src={open.thumbnail}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              draggable={false}
            />
            <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 text-white">
              <h2 id={`${id}-title`} className="text-2xl font-bold">
                {open.title}
              </h2>
              <div className="mt-2 max-w-lg text-sm leading-relaxed text-slate-100">
                {open.content}
              </div>
            </div>
            <button
              ref={closeRef}
              type="button"
              aria-label="閉じる"
              onClick={() => setSelected(null)}
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
