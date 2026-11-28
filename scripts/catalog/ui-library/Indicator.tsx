/**
 * Indicator / Ribbon — 子要素（アイコン・アバター）の角に件数や点を重ねる表示と、カードの角に掛けるリボン
 *
 * 設計参考: Mantine Indicator, Material UI Badge, daisyUI Indicator, Chakra UI Float, Ant Design Badge・Badge.Ribbon, HeroUI Badge
 * - count は max を超えると「99+」、0 は showZero を付けない限り隠す。dot で数字なしの点にする
 * - position（top-end など 9 か所）と offset で置き場所を決める。丸い子（アバター）には offset を少し内側に
 * - processing で波紋のように広がるアニメーション（prefers-reduced-motion では止める）。withBorder で背景色の縁取り
 * - 数字は見た目用で aria-hidden。読み上げは label（例: 「未読 5 件」）を sr-only で添える
 * - Ribbon は角に斜めではなく横帯で掛け、折り返しの影を付ける（Ant Design の Badge.Ribbon 相当）
 */

import { CSSProperties, ReactNode } from "react";

export type IndicatorPosition =
  | "top-start"
  | "top-center"
  | "top-end"
  | "middle-start"
  | "middle-center"
  | "middle-end"
  | "bottom-start"
  | "bottom-center"
  | "bottom-end";
export type IndicatorColor = "red" | "indigo" | "green" | "amber" | "gray";

/** 件数の表示（max を超えたら「max+」） */
export function formatCount(count: number, max = 99): string {
  if (!Number.isFinite(count)) return "";
  return count > max ? `${max}+` : String(Math.max(0, Math.floor(count)));
}

/** 表示するかどうか */
export function shouldShowIndicator({
  count,
  dot,
  showZero,
  disabled,
  content,
}: {
  count?: number;
  dot?: boolean;
  showZero?: boolean;
  disabled?: boolean;
  content?: ReactNode;
}): boolean {
  if (disabled) return false;
  if (dot || content !== undefined) return true;
  if (count === undefined) return false;
  return count > 0 || !!showZero;
}

/** 位置と offset から絶対配置のスタイル */
export function indicatorPosition(
  position: IndicatorPosition,
  offset = 0,
): CSSProperties {
  const [v, h] = position.split("-") as [
    "top" | "middle" | "bottom",
    "start" | "center" | "end",
  ];
  const style: CSSProperties = { position: "absolute" };
  const tx = h === "start" ? "-50%" : h === "end" ? "50%" : "-50%";
  const ty = v === "top" ? "-50%" : v === "bottom" ? "50%" : "-50%";
  if (v === "top") style.top = offset;
  else if (v === "bottom") style.bottom = offset;
  else style.top = "50%";
  if (h === "start") style.insetInlineStart = offset;
  else if (h === "end") style.insetInlineEnd = offset;
  else style.left = "50%";
  style.transform = `translate(${tx}, ${ty})`;
  return style;
}

const COLORS: Record<IndicatorColor, string> = {
  red: "bg-red-500 text-white",
  indigo: "bg-indigo-600 text-white",
  green: "bg-emerald-500 text-white",
  amber: "bg-amber-400 text-slate-900",
  gray: "bg-slate-500 text-white",
};
const PING: Record<IndicatorColor, string> = {
  red: "bg-red-400",
  indigo: "bg-indigo-400",
  green: "bg-emerald-400",
  amber: "bg-amber-300",
  gray: "bg-slate-400",
};

export interface IndicatorProps {
  children: ReactNode;
  count?: number;
  max?: number;
  showZero?: boolean;
  dot?: boolean;
  /** 件数の代わりに出す中身（「新」など） */
  content?: ReactNode;
  /** 読み上げ用の説明（例: 未読 5 件） */
  label?: string;
  position?: IndicatorPosition;
  offset?: number;
  color?: IndicatorColor;
  processing?: boolean;
  withBorder?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Indicator({
  children,
  count,
  max = 99,
  showZero = false,
  dot = false,
  content,
  label,
  position = "top-end",
  offset = 0,
  color = "red",
  processing = false,
  withBorder = true,
  disabled = false,
  className = "",
}: IndicatorProps) {
  const show = shouldShowIndicator({ count, dot, showZero, disabled, content });
  const text =
    content ?? (dot || count === undefined ? null : formatCount(count, max));
  const size = dot ? "size-2.5" : "h-5 min-w-5 px-1.5 text-[11px] leading-5";
  return (
    <span className={`relative inline-flex shrink-0 align-middle ${className}`}>
      {children}
      {show && (
        <span
          aria-hidden="true"
          data-indicator=""
          style={indicatorPosition(position, offset)}
          className="pointer-events-none z-10 inline-flex"
        >
          {processing && (
            <span
              className={`absolute inset-0 animate-ping rounded-full opacity-75 motion-reduce:hidden ${PING[color]}`}
            />
          )}
          <span
            className={`relative inline-flex items-center justify-center whitespace-nowrap rounded-full font-semibold tabular-nums ${size} ${COLORS[color]} ${withBorder ? "ring-2 ring-white" : ""}`}
          >
            {text}
          </span>
        </span>
      )}
      {show && label && <span className="sr-only">{label}</span>}
    </span>
  );
}

export interface RibbonProps {
  text: ReactNode;
  children: ReactNode;
  placement?: "start" | "end";
  color?: IndicatorColor;
  className?: string;
}

const FOLD: Record<IndicatorColor, string> = {
  red: "border-t-red-800",
  indigo: "border-t-indigo-900",
  green: "border-t-emerald-800",
  amber: "border-t-amber-700",
  gray: "border-t-slate-700",
};

export function Ribbon({
  text,
  children,
  placement = "end",
  color = "indigo",
  className = "",
}: RibbonProps) {
  const end = placement === "end";
  return (
    <div className={`relative ${className}`}>
      {children}
      <div className={`absolute top-2 z-10 ${end ? "-right-2" : "-left-2"}`}>
        <span
          className={`block whitespace-nowrap px-2.5 py-0.5 text-xs font-semibold shadow-sm ${COLORS[color]} ${end ? "rounded-l" : "rounded-r"}`}
        >
          {text}
        </span>
        <span
          aria-hidden="true"
          className={`absolute top-full size-0 border-t-8 ${FOLD[color]} ${end ? "right-0 border-r-8 border-r-transparent" : "left-0 border-l-8 border-l-transparent"}`}
        />
      </div>
    </div>
  );
}
