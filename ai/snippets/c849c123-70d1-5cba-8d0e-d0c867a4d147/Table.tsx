/**
 * Table — データテーブル（ゼブラストライプ / ソート / 数値右揃え）
 *
 * 設計原則（Refactoring UI）:
 * - ヘッダー: 背景色 + Semibold + uppercase（小さく）
 * - 数値列: 右揃え + tabular-nums（等幅数字）
 * - ゼブラストライプ: 行が多い場合に視認性向上
 * - アクション列: 最右列に配置
 */

import { ReactNode, useState } from "react";

type SortDirection = "asc" | "desc" | "none";

interface Column<T> {
  key: keyof T | string;
  header: ReactNode;
  /** セルの内容をレンダリングする関数 */
  cell: (row: T) => ReactNode;
  /** 数値列（右揃え + 等幅数字）*/
  numeric?: boolean;
  /** ソート可能か */
  sortable?: boolean;
  /** 列幅のクラス（min-width で縦書きを防ぐ）*/
  widthClass?: string;
  /** 改行禁止（横書きを維持し認知負荷を下げる）*/
  noWrap?: boolean;
}

interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  getRowKey: (row: T) => string | number;
  getRowClassName?: (row: T, rowIndex: number) => string;
  striped?: boolean;
  stickyHeader?: boolean;
  caption?: string;
  emptyMessage?: ReactNode;
  className?: string;
  /** 外部制御のソート（指定時は onSortChange で親がソート済み rows を渡す）*/
  sortKey?: string;
  sortDirection?: SortDirection;
  onSortChange?: (key: string) => void;
}

interface SortState {
  key: string;
  direction: SortDirection;
}

function SortIcon({ direction }: { direction: SortDirection }) {
  return (
    <span className="ml-1 inline-flex flex-col" aria-hidden="true">
      <svg
        className={`h-2.5 w-2.5 ${direction === "asc" ? "text-blue-600" : "text-slate-300"}`}
        fill="currentColor"
        viewBox="0 0 10 6"
      >
        <path d="M5 0L10 6H0z" />
      </svg>
      <svg
        className={`h-2.5 w-2.5 ${direction === "desc" ? "text-blue-600" : "text-slate-300"}`}
        fill="currentColor"
        viewBox="0 0 10 6"
      >
        <path d="M5 6L0 0H10z" />
      </svg>
    </span>
  );
}

export function Table<T>({
  columns,
  rows,
  getRowKey,
  getRowClassName,
  striped = false,
  stickyHeader = false,
  caption,
  emptyMessage = "データがありません",
  className = "",
  sortKey: controlledSortKey,
  sortDirection: controlledDirection,
  onSortChange,
}: TableProps<T>) {
  const [internalSort, setInternalSort] = useState<SortState>({ key: "", direction: "none" });

  const useControlled = controlledSortKey !== undefined && onSortChange !== undefined;
  const sortKey = useControlled ? controlledSortKey : internalSort.key;
  const sortDirection: SortDirection = useControlled ? (controlledDirection ?? "none") : internalSort.direction;

  function handleSort(key: string) {
    if (useControlled) {
      onSortChange(key);
      return;
    }
    setInternalSort((prev) => {
      if (prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return { key: "", direction: "none" };
    });
  }

  return (
    <div className={["overflow-x-auto rounded-lg border border-slate-200", className].filter(Boolean).join(" ")}>
      <table className="min-w-full divide-y divide-slate-200 text-sm">
        {caption && (
          <caption className="px-4 py-2 text-left text-xs text-slate-500">
            {caption}
          </caption>
        )}
        <thead className={["bg-slate-50", stickyHeader ? "sticky top-0 z-10" : ""].join(" ")}>
          <tr className="bg-inherit">
            {columns.map((col) => {
              const key = String(col.key);
              const isActive = sortKey === key;
              const direction: SortDirection = isActive ? sortDirection : "none";

              return (
                <th
                  key={key}
                  scope="col"
                  className={[
                    "px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500",
                    col.numeric ? "text-right tabular-nums" : "text-left",
                    col.sortable ? "cursor-pointer select-none hover:bg-slate-100 transition-colors" : "",
                    col.noWrap ? "whitespace-nowrap" : "",
                    col.widthClass ?? "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  aria-sort={
                    direction === "asc"
                      ? "ascending"
                      : direction === "desc"
                      ? "descending"
                      : undefined
                  }
                  onClick={col.sortable ? () => handleSort(key) : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {col.header}
                    {col.sortable && <SortIcon direction={direction} />}
                  </span>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-12 text-center text-slate-400"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, rowIndex) => (
              <tr
                key={getRowKey(row)}
                className={[
                  "transition-colors",
                  striped && rowIndex % 2 === 1 ? "bg-slate-50" : "bg-white",
                  "hover:bg-blue-50/40",
                  getRowClassName?.(row, rowIndex) ?? "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {columns.map((col) => (
                  <td
                    key={String(col.key)}
                    className={[
                      "px-4 py-3 text-slate-700",
                      col.numeric ? "text-right tabular-nums font-mono" : "",
                      col.noWrap ? "whitespace-nowrap" : "",
                      col.widthClass ?? "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    {col.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// 使用例:
// interface User { id: number; name: string; email: string; score: number }
//
// <Table
//   columns={[
//     { key: "name",  header: "名前",  cell: (r) => r.name,  sortable: true },
//     { key: "email", header: "メール", cell: (r) => r.email },
//     { key: "score", header: "スコア", cell: (r) => r.score, numeric: true, sortable: true },
//     { key: "action", header: "", cell: (r) => <Button size="sm" variant="tertiary">編集</Button> },
//   ]}
//   rows={users}
//   getRowKey={(r) => r.id}
//   striped
// />
