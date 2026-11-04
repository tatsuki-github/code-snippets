/**
 * SearchInput — 検索入力フィールド（アイコン + クリアボタン付き）
 *
 * 設計原則（Refactoring UI §2 フォーム入力）:
 * - 左側に検索アイコン配置で用途を明示
 * - クリアボタンで素早いリセットを提供
 * - キーボードショートカット（⌘K / Ctrl+K）表示オプション
 * - ソフト背景スタイルでカジュアルなフォームに適合
 */

import {
  InputHTMLAttributes,
  forwardRef,
  useId,
} from "react";

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  value: string;
  onValueChange: (value: string) => void;
  onClear?: () => void;
  /** キーボードショートカットヒントを表示 */
  shortcut?: string;
  loading?: boolean;
}

export const SearchInput = forwardRef<HTMLInputElement, SearchInputProps>(
  (
    {
      value,
      onValueChange,
      onClear,
      shortcut,
      loading = false,
      placeholder = "検索...",
      className = "",
      ...props
    },
    ref
  ) => {
    const id = useId();

    function handleClear() {
      onValueChange("");
      onClear?.();
    }

    return (
      <div className={["relative", className].filter(Boolean).join(" ")}>
        {/* 検索アイコン */}
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
          {loading ? (
            <svg
              className="h-5 w-5 animate-spin text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4l3-3-3-3v4a8 8 0 00-8 8h4z" />
            </svg>
          ) : (
            <svg
              className="h-5 w-5 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          )}
        </div>

        {/* 入力 */}
        <input
          ref={ref}
          id={id}
          type="search"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={[
            "w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-10",
            "text-sm text-slate-900 placeholder-slate-400",
            "transition-colors duration-150",
            "hover:border-slate-300",
            "focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20",
            value ? "pr-9" : shortcut ? "pr-16" : "pr-4",
          ].join(" ")}
          {...props}
        />

        {/* クリアボタン or ショートカットヒント */}
        <div className="absolute inset-y-0 right-0 flex items-center pr-3">
          {value ? (
            <button
              type="button"
              onClick={handleClear}
              aria-label="検索をクリア"
              className="rounded p-0.5 text-slate-400 hover:text-slate-600 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          ) : shortcut ? (
            <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-400 font-mono">
              {shortcut}
            </kbd>
          ) : null}
        </div>
      </div>
    );
  }
);

SearchInput.displayName = "SearchInput";

// 使用例:
// const [query, setQuery] = useState("");
// <SearchInput
//   value={query}
//   onValueChange={setQuery}
//   placeholder="プロジェクトを検索..."
//   shortcut="⌘K"
// />
