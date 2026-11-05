import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  /** 並び替えに使う値。指定すると列が並び替え可能になる。 */
  sortValue?: (row: T) => string | number | null | undefined;
  align?: "left" | "right";
};
type SortState = { key: string; dir: "asc" | "desc" } | null;

export type DataTableProps<T> = {
  columns: Column<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** 表の内容を説明する見出し（スクリーンリーダー用に必須）。 */
  caption: string;
  pageSize?: number;
  selectable?: boolean;
  onSelectionChange?: (ids: string[]) => void;
  loading?: boolean;
  emptyText?: string;
  initialSort?: { key: string; dir: "asc" | "desc" };
  className?: string;
  /**
   * サーバー側ページング: onPageChange を渡すと、rows は「現在のページの行」とみなし、
   * 総件数(total)と現在ページ(page, 0 始まり)は親が管理する。並び替えは表示中の行に対してのみ行う。
   * 行選択はページをまたいで保持される（行が入れ替わっても選択は自動では外れない）。
   */
  total?: number;
  page?: number;
  onPageChange?: (page: number) => void;
};

const collator = new Intl.Collator("ja", { numeric: true, sensitivity: "base" });
function compare(a: string | number | null | undefined, b: string | number | null | undefined): number {
  const an = a === null || a === undefined || a === "";
  const bn = b === null || b === undefined || b === "";
  if (an || bn) return an === bn ? 0 : an ? 1 : -1; // 空値は常に末尾
  return typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
}

export function DataTable<T>({ columns, rows, getRowId, caption, pageSize = 10, selectable = false, onSelectionChange, loading = false, emptyText = "データがありません", initialSort, className = "", total, page: controlledPage, onPageChange }: DataTableProps<T>) {
  const manual = onPageChange !== undefined;
  const [sort, setSort] = useState<SortState>(initialSort ?? null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const headId = useId();
  const onSel = useRef(onSelectionChange);
  onSel.current = onSelectionChange;

  const sorted = useMemo(() => {
    const col = sort ? columns.find((c) => c.key === sort.key) : undefined;
    if (!sort || !col?.sortValue) return rows;
    const f = col.sortValue;
    const sign = sort.dir === "asc" ? 1 : -1;
    // 空値は方向に関わらず末尾に置く。元の並びを同値の第 2 キーにして安定ソートにする。
    return rows.map((r, i) => ({ r, i, v: f(r) })).sort((x, y) => {
      const xe = x.v === null || x.v === undefined || x.v === "";
      const ye = y.v === null || y.v === undefined || y.v === "";
      if (xe || ye) return xe === ye ? x.i - y.i : xe ? 1 : -1;
      return compare(x.v, y.v) * sign || x.i - y.i;
    }).map((x) => x.r);
  }, [rows, columns, sort]);

  const totalCount = manual ? (total ?? rows.length) : sorted.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const safePage = Math.min(manual ? (controlledPage ?? 0) : page, pageCount - 1);
  useEffect(() => { if (!manual && page !== safePage) setPage(safePage); }, [manual, page, safePage]);
  const goTo = (p: number) => (manual ? onPageChange(p) : setPage(p));
  const visible = manual ? sorted : sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  // 行が入れ替わったとき、存在しなくなった ID の選択を外す
  useEffect(() => {
    if (manual) return; // サーバー側ページングでは他のページの行が rows に無いため、選択を外さない
    const ids = new Set(rows.map(getRowId));
    setSelected((prev) => {
      const next = new Set([...prev].filter((id) => ids.has(id)));
      if (next.size === prev.size) return prev;
      onSel.current?.([...next]);
      return next;
    });
  }, [manual, rows, getRowId]);

  const commit = (next: Set<string>) => { setSelected(next); onSel.current?.([...next]); };
  const pageIds = visible.map(getRowId);
  const selectedOnPage = pageIds.filter((id) => selected.has(id)).length;
  const allOnPage = pageIds.length > 0 && selectedOnPage === pageIds.length;
  const headerCheck = useRef<HTMLInputElement>(null);
  useEffect(() => { if (headerCheck.current) headerCheck.current.indeterminate = selectedOnPage > 0 && !allOnPage; }, [selectedOnPage, allOnPage]);

  const cycleSort = (key: string) => setSort((s) => (s?.key !== key ? { key, dir: "asc" } : s.dir === "asc" ? { key, dir: "desc" } : null));
  const from = visible.length === 0 ? 0 : safePage * pageSize + 1;
  const to = from === 0 ? 0 : from - 1 + visible.length;

  return (
    <div className={`w-full ${className}`}>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[32rem] border-collapse text-sm" aria-busy={loading}>
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-600">
            <tr>
              {selectable && (
                <th scope="col" className="w-10 px-3 py-2">
                  <input ref={headerCheck} type="checkbox" aria-label="このページの行をすべて選択" checked={allOnPage} disabled={loading || pageIds.length === 0}
                    onChange={() => { const next = new Set(selected); pageIds.forEach((id) => (allOnPage ? next.delete(id) : next.add(id))); commit(next); }} />
                </th>
              )}
              {columns.map((c) => {
                const active = sort?.key === c.key ? sort : null;
                return (
                  <th key={c.key} scope="col" aria-sort={c.sortValue ? (active ? (active.dir === "asc" ? "ascending" : "descending") : "none") : undefined} className={`px-3 py-2 ${c.align === "right" ? "text-right" : ""}`}>
                    {c.sortValue ? (
                      <button type="button" onClick={() => cycleSort(c.key)} className="inline-flex items-center gap-1 rounded hover:text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                        {c.header}<span aria-hidden="true">{active ? (active.dir === "asc" ? "▲" : "▼") : "↕"}</span>
                      </button>
                    ) : c.header}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading
              ? Array.from({ length: Math.min(pageSize, 5) }, (_, i) => (
                  <tr key={`s${i}`} aria-hidden="true">
                    {(selectable ? [null, ...columns] : columns).map((_c, j) => <td key={j} className="px-3 py-3"><div className="h-4 animate-pulse rounded bg-slate-200" /></td>)}
                  </tr>
                ))
              : visible.length === 0
                ? <tr><td colSpan={columns.length + (selectable ? 1 : 0)} className="px-3 py-10 text-center text-slate-500">{emptyText}</td></tr>
                : visible.map((row) => {
                    const id = getRowId(row);
                    const isSel = selected.has(id);
                    return (
                      <tr key={id} aria-selected={selectable ? isSel : undefined} className={isSel ? "bg-blue-50" : "hover:bg-slate-50"}>
                        {selectable && <td className="px-3 py-2"><input type="checkbox" aria-label={`行 ${id} を選択`} checked={isSel} onChange={() => { const next = new Set(selected); isSel ? next.delete(id) : next.add(id); commit(next); }} /></td>}
                        {columns.map((c) => <td key={c.key} className={`px-3 py-2 ${c.align === "right" ? "text-right tabular-nums" : ""}`}>{c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? "")}</td>)}
                      </tr>
                    );
                  })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <p id={headId} aria-live="polite">{loading ? "読み込み中…" : `${from}–${to} / ${totalCount}件${selectable && selected.size ? `（${selected.size}件選択中）` : ""}`}</p>
        <div className="flex items-center gap-2">
          <button type="button" className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40" disabled={safePage === 0 || loading} onClick={() => goTo(safePage - 1)}>前へ</button>
          <span aria-label={`${pageCount}ページ中 ${safePage + 1}ページ目`}>{safePage + 1} / {pageCount}</span>
          <button type="button" className="rounded border border-slate-300 px-3 py-1 disabled:opacity-40" disabled={safePage >= pageCount - 1 || loading} onClick={() => goTo(safePage + 1)}>次へ</button>
        </div>
      </div>
    </div>
  );
}
