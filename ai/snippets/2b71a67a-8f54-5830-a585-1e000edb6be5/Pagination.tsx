/**
 * Pagination — ページネーション
 *
 * 設計原則（Refactoring UI）:
 * - ページ番号 + 前後ボタンのパターン（データテーブル向け）
 * - 省略記号（…）で長いページリストをコンパクトに
 * - aria-label / aria-current でアクセシビリティ確保
 */

interface PaginationProps {
  /** 現在のページ（1始まり）*/
  page: number;
  /** 総ページ数 */
  totalPages: number;
  onPageChange: (page: number) => void;
  /** 現在ページの前後に表示するページ数 */
  siblings?: number;
  className?: string;
}

function range(start: number, end: number): number[] {
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

function buildPages(page: number, total: number, siblings: number): (number | "...")[] {
  if (total <= siblings * 2 + 5) return range(1, total);

  const left = Math.max(2, page - siblings);
  const right = Math.min(total - 1, page + siblings);

  const pages: (number | "...")[] = [1];
  if (left > 2) pages.push("...");
  pages.push(...range(left, right));
  if (right < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
  siblings = 1,
  className = "",
}: PaginationProps) {
  if (totalPages <= 1) return null;

  const pages = buildPages(page, totalPages, siblings);

  const buttonBase =
    "inline-flex h-9 min-w-[36px] items-center justify-center rounded-md px-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 disabled:opacity-40 disabled:cursor-not-allowed";
  const activeClass = "bg-blue-600 text-white shadow-sm";
  const inactiveClass = "text-slate-600 hover:bg-slate-100";

  return (
    <nav
      role="navigation"
      aria-label="ページネーション"
      className={["flex items-center gap-1", className].filter(Boolean).join(" ")}
    >
      {/* 前のページ */}
      <button
        type="button"
        onClick={() => onPageChange(page - 1)}
        disabled={page === 1}
        aria-label="前のページ"
        className={[buttonBase, inactiveClass].join(" ")}
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
        </svg>
      </button>

      {/* ページ番号 */}
      {pages.map((p, i) =>
        p === "..." ? (
          <span
            key={`ellipsis-${i}`}
            className="inline-flex h-9 w-9 items-center justify-center text-sm text-slate-400"
            aria-hidden="true"
          >
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-label={`${p}ページ目`}
            aria-current={p === page ? "page" : undefined}
            className={[buttonBase, p === page ? activeClass : inactiveClass].join(" ")}
          >
            {p}
          </button>
        )
      )}

      {/* 次のページ */}
      <button
        type="button"
        onClick={() => onPageChange(page + 1)}
        disabled={page === totalPages}
        aria-label="次のページ"
        className={[buttonBase, inactiveClass].join(" ")}
      >
        <svg
          className="h-4 w-4"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </nav>
  );
}

// 使用例:
// const [page, setPage] = useState(1);
// const ITEMS_PER_PAGE = 10;
// const totalPages = Math.ceil(items.length / ITEMS_PER_PAGE);
//
// <Pagination
//   page={page}
//   totalPages={totalPages}
//   onPageChange={setPage}
//   siblings={1}
// />
