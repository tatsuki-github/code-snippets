/**
 * HoverEffectCards — ホバー（またはフォーカス）中のカードへ、背景のハイライトが滑って移動するカード一覧
 *
 * 設計参考: Aceternity UI Card Hover Effect
 * - ハイライトは一覧に 1 つだけの aria-hidden 要素で、注目中のカードの位置・大きさ（relativeRect）へ transform で移る
 * - 何も注目していない状態から現れるときは滑らせずにその場でフェードイン、カード間の移動だけを滑らせる
 * - 各カードはリンク（href あり）か通常の要素。キーボードでリンクを移るとハイライトも付いてくる
 * - ハイライトが無くても文字は読める（タッチ端末向け）。prefers-reduced-motion では移動の遷移を切る
 */

import { HTMLAttributes, useRef, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type Box = { left: number; top: number; width: number; height: number };

/** 子の矩形を親の左上を原点とした座標にする */
export function relativeRect(child: Box, parent: Box): Box {
  return {
    left: child.left - parent.left,
    top: child.top - parent.top,
    width: child.width,
    height: child.height,
  };
}

export interface HoverEffectItem {
  title: string;
  description: string;
  href?: string;
}

export interface HoverEffectCardsProps extends HTMLAttributes<HTMLUListElement> {
  items: HoverEffectItem[];
}

export function HoverEffectCards({
  items,
  className,
  onPointerLeave,
  ...rest
}: HoverEffectCardsProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [slide, setSlide] = useState(false);
  const [active, setActive] = useState<number | null>(null);

  const focusOn = (i: number, el: HTMLElement) => {
    const list = listRef.current;
    if (!list) return;
    setSlide(box !== null);
    setBox(
      relativeRect(el.getBoundingClientRect(), list.getBoundingClientRect()),
    );
    setActive(i);
  };
  const clear = () => {
    setBox(null);
    setActive(null);
  };

  return (
    <ul
      ref={listRef}
      className={cx(
        "relative grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2 lg:grid-cols-3",
        className,
      )}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        clear();
      }}
      {...rest}
    >
      <li
        aria-hidden="true"
        data-highlight={box ? "on" : "off"}
        className={cx(
          "pointer-events-none absolute left-0 top-0 rounded-2xl bg-slate-200 motion-reduce:transition-none",
          slide
            ? "transition-[transform,width,height,opacity] duration-300 ease-out"
            : "transition-opacity duration-200",
          box ? "opacity-100" : "opacity-0",
        )}
        style={
          box
            ? {
                transform: `translate(${box.left}px, ${box.top}px)`,
                width: box.width,
                height: box.height,
              }
            : { width: 0, height: 0 }
        }
      />
      {items.map((it, i) => {
        const inner = (
          <div className="relative z-10 h-full rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="font-semibold text-slate-900">{it.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {it.description}
            </p>
          </div>
        );
        return (
          <li
            key={`${it.title}-${i}`}
            data-active={active === i ? "true" : "false"}
            className="relative p-2"
            onPointerEnter={(e) => focusOn(i, e.currentTarget)}
            onFocus={(e) => focusOn(i, e.currentTarget)}
            onBlur={(e) => {
              if (
                !e.currentTarget.contains(e.relatedTarget as Node | null) &&
                !listRef.current?.contains(e.relatedTarget as Node | null)
              )
                clear();
            }}
          >
            {it.href ? (
              <a
                href={it.href}
                className="block h-full rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                {inner}
              </a>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ul>
  );
}
