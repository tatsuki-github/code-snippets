/**
 * ImageList — 画像をタイル状に並べる一覧（standard / quilted / woven / masonry、タイトルバー付き）
 *
 * 設計参考: Material UI Image List / ImageListItemBar
 * - standard: 同じ大きさの格子。quilted: 項目ごとに cols / rows で縦横に広げるキルト状。CSS Grid で並べる
 * - woven: 1 つおきに高さを変えて中央に寄せる織り目状。masonry: CSS columns で高さの違う画像を詰める
 * - タイトルバー（title / subtitle / 右端のアクション）は下に置く・画像に重ねる（上／下）を選べる
 * - 一覧は ul/li、画像の alt は項目ごとに必須。広げる量の補正は純粋関数 clampSpan / wovenHeight
 */

import { CSSProperties, ReactNode } from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface ImageListItem {
  src: string;
  alt: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  /** quilted で横に広げる列数 */
  cols?: number;
  /** quilted で縦に広げる行数 */
  rows?: number;
  /** masonry での高さ（px）。省略時は画像の本来の比率 */
  height?: number;
  /** タイトルバー右端のボタンなど */
  action?: ReactNode;
}

export type ImageListVariant = "standard" | "quilted" | "woven" | "masonry";
export type TitleBarPosition = "none" | "below" | "bottom" | "top";

/** 広げる量を 1〜max に収める */
export function clampSpan(span: number | undefined, max: number): number {
  const n = Math.round(span ?? 1);
  return Math.min(Math.max(1, max), Math.max(1, n));
}

/** woven の各項目の高さ（偶数番目は行の高さ、奇数番目は 70%） */
export function wovenHeight(index: number, rowHeight: number): number {
  return index % 2 === 0 ? rowHeight : Math.round(rowHeight * 0.7);
}

export interface ImageListProps {
  items: ImageListItem[];
  variant?: ImageListVariant;
  cols?: number;
  /** 1 行の高さ（px）。masonry では使わない */
  rowHeight?: number;
  gap?: number;
  titleBar?: TitleBarPosition;
  "aria-label"?: string;
  className?: string;
}

function Bar({
  item,
  position,
}: {
  item: ImageListItem;
  position: Exclude<TitleBarPosition, "none">;
}) {
  if (!item.title && !item.subtitle && !item.action) return null;
  const overlay = position !== "below";
  return (
    <div
      className={cx(
        "flex items-center gap-2 px-3 py-2",
        overlay && "absolute inset-x-0 text-white",
        position === "bottom" &&
          "bottom-0 bg-gradient-to-t from-black/70 to-transparent pt-6",
        position === "top" &&
          "top-0 bg-gradient-to-b from-black/70 to-transparent pb-6",
        !overlay && "text-slate-800",
      )}
    >
      <div className="min-w-0 flex-1">
        {item.title && (
          <p className="truncate text-sm font-medium">{item.title}</p>
        )}
        {item.subtitle && (
          <p
            className={cx(
              "truncate text-xs",
              overlay ? "text-white/80" : "text-slate-500",
            )}
          >
            {item.subtitle}
          </p>
        )}
      </div>
      {item.action}
    </div>
  );
}

export function ImageList({
  items,
  variant = "standard",
  cols = 3,
  rowHeight = 140,
  gap = 8,
  titleBar = "none",
  "aria-label": ariaLabel,
  className,
}: ImageListProps) {
  const below = titleBar === "below";

  if (variant === "masonry") {
    return (
      <ul
        aria-label={ariaLabel}
        className={className}
        style={{ columnCount: cols, columnGap: gap }}
      >
        {items.map((item, i) => (
          <li
            key={i}
            className="relative overflow-hidden rounded-md"
            style={{ breakInside: "avoid", marginBottom: gap }}
          >
            <img
              src={item.src}
              alt={item.alt}
              loading="lazy"
              className="block w-full object-cover"
              style={item.height ? { height: item.height } : undefined}
            />
            {titleBar !== "none" && <Bar item={item} position={titleBar} />}
          </li>
        ))}
      </ul>
    );
  }

  const grid: CSSProperties = {
    display: "grid",
    gridTemplateColumns: `repeat(${Math.max(1, cols)}, minmax(0, 1fr))`,
    gridAutoRows: below ? "auto" : rowHeight,
    gap,
  };

  return (
    <ul aria-label={ariaLabel} className={className} style={grid}>
      {items.map((item, i) => {
        const colSpan = variant === "quilted" ? clampSpan(item.cols, cols) : 1;
        const rowSpan = variant === "quilted" ? clampSpan(item.rows, 99) : 1;
        const imgHeight =
          variant === "woven"
            ? wovenHeight(i, rowHeight)
            : below
              ? rowHeight * rowSpan + gap * (rowSpan - 1)
              : undefined;
        return (
          <li
            key={i}
            className={cx(
              "relative flex flex-col",
              variant === "woven" ? "justify-center" : "",
            )}
            style={{
              gridColumn: `span ${colSpan}`,
              gridRow: `span ${rowSpan}`,
            }}
          >
            <div
              className={cx(
                "relative overflow-hidden rounded-md",
                !imgHeight && "h-full",
              )}
              style={imgHeight ? { height: imgHeight } : undefined}
            >
              <img
                src={item.src}
                alt={item.alt}
                loading="lazy"
                className="size-full object-cover"
              />
              {(titleBar === "bottom" || titleBar === "top") && (
                <Bar item={item} position={titleBar} />
              )}
            </div>
            {below && <Bar item={item} position="below" />}
          </li>
        );
      })}
    </ul>
  );
}
