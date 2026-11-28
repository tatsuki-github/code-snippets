/**
 * FocusCards — ホバー（またはフォーカス）したカード以外がぼけて暗くなる画像カードのグリッド
 *
 * 設計参考: Aceternity UI Focus Cards
 * - 注目中のカードは純粋関数 focusState（active / dimmed / idle）で決め、それ以外に blur と縮小をかける
 * - 各カードはリンク（href あり）かフォーカスできる要素で、キーボードで移っても同じ見た目になる
 * - タイトルはホバー中に浮かび上がるが、タッチ端末（hover: none）では常に表示し、読み上げでは常に読める
 * - prefers-reduced-motion ではぼかし・縮小の遷移を切る（状態の変化は残す）
 */

import { HTMLAttributes, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface FocusCardItem {
  title: string;
  src: string;
  alt?: string;
  href?: string;
}

export type FocusState = "active" | "dimmed" | "idle";

/** index 番目のカードの状態。何も注目していなければ全部 idle */
export const focusState = (index: number, active: number | null): FocusState =>
  active === null ? "idle" : active === index ? "active" : "dimmed";

export interface FocusCardsProps extends HTMLAttributes<HTMLUListElement> {
  cards: FocusCardItem[];
}

export function FocusCards({ cards, className, ...rest }: FocusCardsProps) {
  const [active, setActive] = useState<number | null>(null);
  return (
    <>
      <style>{`@media (hover: none){[data-focus-title]{opacity:1!important}}`}</style>
      <ul
        className={cx(
          "grid list-none grid-cols-1 gap-6 p-0 sm:grid-cols-2 lg:grid-cols-3",
          className,
        )}
        onPointerLeave={() => setActive(null)}
        {...rest}
      >
        {cards.map((card, i) => {
          const state = focusState(i, active);
          const body = (
            <>
              <img
                src={card.src}
                alt={card.alt ?? ""}
                className="absolute inset-0 h-full w-full object-cover"
                draggable={false}
              />
              <span
                data-focus-title=""
                className={cx(
                  "absolute inset-0 flex items-end bg-gradient-to-t from-black/70 to-transparent p-4 transition-opacity duration-300 motion-reduce:transition-none",
                  state === "active" ? "opacity-100" : "opacity-0",
                )}
              >
                <span className="text-lg font-semibold text-white">
                  {card.title}
                </span>
              </span>
            </>
          );
          const common = {
            onPointerEnter: () => setActive(i),
            onFocus: () => setActive(i),
            onBlur: () => setActive((a) => (a === i ? null : a)),
            className: "relative block h-full w-full focus:outline-none",
          };
          return (
            <li
              key={`${card.title}-${i}`}
              data-state={state}
              className={cx(
                "relative h-60 overflow-hidden rounded-xl bg-slate-200 transition-all duration-300 ease-out focus-within:ring-2 focus-within:ring-sky-500 focus-within:ring-offset-2 motion-reduce:transition-none",
                state === "dimmed" && "scale-[0.98] blur-sm brightness-75",
              )}
            >
              {card.href ? (
                <a href={card.href} {...common}>
                  {body}
                </a>
              ) : (
                <div
                  tabIndex={0}
                  role="img"
                  aria-label={card.title}
                  {...common}
                >
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
