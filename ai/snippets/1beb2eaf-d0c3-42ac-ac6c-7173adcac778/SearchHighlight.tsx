/**
 * SearchHighlight — 検索語に一致した部分を <mark> でハイライト
 *
 * 設計参考: Material UI Autocomplete の autosuggest-highlight 例（依存なしで実装）
 * - 正規表現の特殊文字をエスケープ、複数語（空白区切り）・大文字小文字無視に対応
 */

import { ReactNode } from "react";

interface SearchHighlightProps {
  text: string;
  query: string;
  className?: string;
  markClassName?: string;
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function SearchHighlight({ text, query, className = "", markClassName = "rounded bg-yellow-200 px-0.5 text-slate-900" }: SearchHighlightProps) {
  const terms = query.split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (terms.length === 0) return <span className={className}>{text}</span>;

  const parts: ReactNode[] = text.split(new RegExp(`(${terms.join("|")})`, "gi")).map((part, i) =>
    i % 2 === 1 ? (
      <mark key={i} className={markClassName}>
        {part}
      </mark>
    ) : (
      part
    )
  );
  return <span className={className}>{parts}</span>;
}
