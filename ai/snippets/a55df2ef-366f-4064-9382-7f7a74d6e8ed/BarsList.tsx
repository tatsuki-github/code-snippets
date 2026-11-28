/**
 * BarsList — 名前の背後に横棒を敷いたランキング風の一覧（参照元・人気ページ・地域別件数など）
 *
 * 設計参考: Mantine BarsList, Tremor BarList
 * - 棒の長さは最大値に対する比、右端に値と全体に占める割合を出す（barsListRows は純粋関数で export）
 * - 既定で値の大きい順に並べる（sort="none" で入力順）。limit を超える分は「すべて表示」で開く（aria-expanded）
 * - 行に href を渡すとリンク、onItemClick を渡すとボタンになる。棒は装飾なので aria-hidden、値は文字で読める
 * - 一覧は ul / li、見出し行（名前・値）は列の意味を示す。色は行ごとに color で変えられる
 */

import { ReactNode, useState } from "react";

export interface BarsListItem {
  name: string;
  value: number;
  color?: string;
  href?: string;
  icon?: ReactNode;
}

export interface BarsListRow extends BarsListItem {
  /** 最大値に対する比（0〜1） */
  ratio: number;
  /** 合計に対する割合（0〜1） */
  share: number;
}

/** 並べ替えと比率の計算 */
export function barsListRows(
  data: BarsListItem[],
  sort: "desc" | "asc" | "none" = "desc",
): BarsListRow[] {
  const max = Math.max(0, ...data.map((d) => d.value));
  const total = data.reduce((a, d) => a + Math.max(0, d.value), 0);
  const rows = data.map((d) => ({
    ...d,
    ratio: max > 0 ? Math.max(0, d.value) / max : 0,
    share: total > 0 ? Math.max(0, d.value) / total : 0,
  }));
  if (sort === "desc") rows.sort((a, b) => b.value - a.value);
  else if (sort === "asc") rows.sort((a, b) => a.value - b.value);
  return rows;
}

export interface BarsListProps {
  data: BarsListItem[];
  /** 一覧の名前（読み上げ用） */
  label: string;
  nameLabel?: string;
  valueLabel?: string;
  sort?: "desc" | "asc" | "none";
  /** 最初に出す件数（超える分は「すべて表示」） */
  limit?: number;
  showShare?: boolean;
  formatValue?: (v: number) => string;
  barColor?: string;
  onItemClick?: (item: BarsListItem) => void;
  className?: string;
}

export function BarsList({
  data,
  label,
  nameLabel = "名前",
  valueLabel = "値",
  sort = "desc",
  limit,
  showShare = true,
  formatValue = (v) => v.toLocaleString("ja-JP"),
  barColor = "#dbeafe",
  onItemClick,
  className = "",
}: BarsListProps) {
  const [expanded, setExpanded] = useState(false);
  const rows = barsListRows(data, sort);
  const visible = limit && !expanded ? rows.slice(0, limit) : rows;
  return (
    <div className={["w-full text-sm", className].join(" ")}>
      <div
        aria-hidden
        className="mb-1 flex justify-between px-2 text-xs font-medium text-slate-500"
      >
        <span>{nameLabel}</span>
        <span>{valueLabel}</span>
      </div>
      <ul aria-label={label} className="space-y-1">
        {visible.map((r, i) => {
          const body = (
            <>
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 rounded"
                style={{
                  width: `${Math.max(r.ratio > 0 ? 2 : 0, r.ratio * 100)}%`,
                  background: r.color ?? barColor,
                }}
              />
              <span className="relative flex min-w-0 items-center gap-2">
                {r.icon && <span aria-hidden>{r.icon}</span>}
                <span className="truncate text-slate-800">{r.name}</span>
              </span>
              <span className="relative shrink-0 tabular-nums text-slate-900">
                {formatValue(r.value)}
                {showShare && (
                  <span className="ml-2 text-xs text-slate-500">
                    {Math.round(r.share * 1000) / 10}%
                  </span>
                )}
              </span>
            </>
          );
          const cls =
            "relative flex w-full items-center justify-between gap-3 rounded px-2 py-1.5 text-left";
          return (
            <li key={`${r.name}-${i}`}>
              {r.href ? (
                <a
                  href={r.href}
                  className={`${cls} hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
                >
                  {body}
                </a>
              ) : onItemClick ? (
                <button
                  type="button"
                  onClick={() => onItemClick(r)}
                  className={`${cls} hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
                >
                  {body}
                </button>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ul>
      {limit !== undefined && rows.length > limit && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((e) => !e)}
          className="mt-2 rounded px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
        >
          {expanded ? "折りたたむ" : `すべて表示（${rows.length} 件）`}
        </button>
      )}
    </div>
  );
}
