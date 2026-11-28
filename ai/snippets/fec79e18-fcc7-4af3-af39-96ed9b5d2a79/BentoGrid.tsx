/**
 * BentoGrid — 大小のカードを弁当箱のように並べる機能紹介グリッド（BentoGrid / BentoCard）
 *
 * 設計参考: Magic UI Bento Grid, Aceternity UI Bento Grid
 * - BentoGrid は 3 列のグリッド。BentoCard の size（sm / wide / tall / large）を bentoSpan で col-span / row-span に変える
 * - カードは見出し・説明・アイコン・背景（任意の ReactNode）と、行き先リンク（cta）を持つ
 * - ホバーで中身が少し上がり、下からリンクが現れる。中のリンクにキーボードフォーカスが入っても同じ見た目になる
 * - タッチ端末（hover: none）ではリンクを最初から表示する。背景は aria-hidden、prefers-reduced-motion では動かさない
 */

import { HTMLAttributes, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type BentoSize = "sm" | "wide" | "tall" | "large";

/** カードの大きさをグリッドの span に（md 以上で効く。スマホでは 1 列） */
export function bentoSpan(size: BentoSize = "sm"): string {
  switch (size) {
    case "wide":
      return "md:col-span-2";
    case "tall":
      return "md:row-span-2";
    case "large":
      return "md:col-span-2 md:row-span-2";
    default:
      return "md:col-span-1";
  }
}

export interface BentoGridProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function BentoGrid({ className, children, ...rest }: BentoGridProps) {
  return (
    <div
      className={cx(
        "grid w-full auto-rows-[14rem] grid-cols-1 gap-4 md:grid-cols-3",
        className,
      )}
      {...rest}
    >
      <style>{`@media (hover: none){[data-bento-cta]{opacity:1!important;transform:none!important}[data-bento-body]{transform:none!important}}`}</style>
      {children}
    </div>
  );
}

export interface BentoCardProps extends Omit<
  HTMLAttributes<HTMLElement>,
  "title"
> {
  name: ReactNode;
  description: ReactNode;
  icon?: ReactNode;
  /** 背景の飾り（グラデーション・図など） */
  background?: ReactNode;
  href?: string;
  cta?: string;
  size?: BentoSize;
}

export function BentoCard({
  name,
  description,
  icon,
  background,
  href,
  cta = "詳しく見る",
  size = "sm",
  className,
  ...rest
}: BentoCardProps) {
  const move =
    "transition-all duration-300 ease-out motion-reduce:transition-none";
  return (
    <article
      className={cx(
        "group relative flex flex-col justify-end overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm",
        "focus-within:ring-2 focus-within:ring-sky-500 focus-within:ring-offset-2",
        bentoSpan(size),
        className,
      )}
      {...rest}
    >
      {background && (
        <div
          aria-hidden="true"
          className={cx(
            "pointer-events-none absolute inset-0",
            move,
            "group-hover:scale-105 group-focus-within:scale-105",
          )}
        >
          {background}
        </div>
      )}
      <div
        data-bento-body=""
        className={cx(
          "relative z-10 flex flex-col gap-1 p-6",
          move,
          href &&
            "group-hover:-translate-y-8 group-focus-within:-translate-y-8",
        )}
      >
        {icon && (
          <span className="mb-2 inline-flex h-10 w-10 items-center justify-center text-slate-700 [&>svg]:h-8 [&>svg]:w-8">
            {icon}
          </span>
        )}
        <h3 className="text-lg font-semibold text-slate-900">{name}</h3>
        <p className="max-w-md text-sm text-slate-600">{description}</p>
      </div>
      {href && (
        <div
          data-bento-cta=""
          className={cx(
            "absolute bottom-0 z-10 flex w-full translate-y-8 p-4 opacity-0",
            move,
            "group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100",
          )}
        >
          <a
            href={href}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-sm font-medium text-indigo-600 hover:bg-indigo-50 focus:outline-none"
          >
            {cta}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </a>
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-colors duration-300 group-hover:bg-slate-900/[.03]"
      />
    </article>
  );
}
