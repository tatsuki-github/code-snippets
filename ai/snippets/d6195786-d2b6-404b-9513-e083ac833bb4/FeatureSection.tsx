/**
 * FeatureSection — アイコン付きの機能紹介をグリッドに並べるセクション
 *
 * 設計参考: Aceternity Feature Sections
 * - variant="bordered" はセルの間にだけ区切り線を引く（どの辺に線を付けるかは純粋関数 featureBorders で計算）
 * - variant="cards" は角丸カード。どちらもホバー（とフォーカス）で左の帯が伸び、背景がうっすら色づく
 * - section + aria-labelledby で見出しを結び、機能は ul / li で並べる。アイコンは装飾なので aria-hidden
 * - 列数は columns（2〜4）。狭い画面では 1 列、sm で 2 列にしてから指定列へ広げる。reduced-motion では遷移なし
 */

import { ReactNode, useId } from "react";

export interface Feature {
  title: string;
  description: ReactNode;
  icon?: ReactNode;
  href?: string;
}

/** index 番目のセルに付ける線（右・下）。行の最後と最終行には付けない */
export function featureBorders(index: number, total: number, columns: number) {
  const cols = Math.max(1, columns);
  const rows = Math.ceil(total / cols);
  const row = Math.floor(index / cols);
  const lastInRow = index % cols === cols - 1 || index === total - 1;
  return { right: !lastInRow, bottom: row < rows - 1 };
}

const COLS = {
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
  4: "lg:grid-cols-4",
} as const;

interface FeatureSectionProps {
  title?: ReactNode;
  description?: ReactNode;
  features: Feature[];
  columns?: 2 | 3 | 4;
  variant?: "bordered" | "cards";
  className?: string;
}

export function FeatureSection({
  title,
  description,
  features,
  columns = 3,
  variant = "bordered",
  className = "",
}: FeatureSectionProps) {
  const id = useId();
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={["px-6 py-14", className].join(" ")}
    >
      {(title || description) && (
        <div className="mx-auto mb-10 max-w-2xl text-center">
          {title && (
            <h2
              id={id}
              className="text-3xl font-bold tracking-tight text-slate-900"
            >
              {title}
            </h2>
          )}
          {description && <p className="mt-3 text-slate-600">{description}</p>}
        </div>
      )}
      <ul
        className={[
          "mx-auto grid max-w-6xl grid-cols-1 sm:grid-cols-2",
          COLS[columns],
          variant === "cards" ? "gap-4" : "",
        ].join(" ")}
      >
        {features.map((f, i) => {
          const b = featureBorders(i, features.length, columns);
          const cell = (
            <>
              <span
                aria-hidden="true"
                className="absolute left-0 top-8 h-6 w-1 rounded-r-full bg-slate-300 transition-all duration-200 group-hover:h-10 group-hover:bg-sky-500 group-focus-within:h-10 group-focus-within:bg-sky-500 motion-reduce:transition-none"
              />
              {f.icon && (
                <span
                  aria-hidden="true"
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700 [&>svg]:h-5 [&>svg]:w-5"
                >
                  {f.icon}
                </span>
              )}
              <h3 className="text-base font-semibold text-slate-900 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none">
                {f.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {f.description}
              </p>
            </>
          );
          return (
            <li
              key={f.title}
              data-border-right={b.right || undefined}
              data-border-bottom={b.bottom || undefined}
              className={[
                "group relative overflow-hidden p-8 transition-colors duration-200 hover:bg-gradient-to-b hover:from-slate-50 hover:to-transparent motion-reduce:transition-none",
                variant === "cards"
                  ? "rounded-2xl border border-slate-200 bg-white"
                  : "border-slate-200",
                variant === "bordered"
                  ? "max-sm:border-b sm:max-lg:border-b"
                  : "",
                variant === "bordered" && b.right ? "lg:border-r" : "",
                variant === "bordered" && b.bottom ? "lg:border-b" : "",
              ].join(" ")}
            >
              {f.href ? (
                <a
                  href={f.href}
                  className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  {cell}
                </a>
              ) : (
                cell
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
