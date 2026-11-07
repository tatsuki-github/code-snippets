/**
 * Breadcrumb — パンくずリスト（長い階層は中間を省略）
 *
 * 設計参考: shadcn/ui Breadcrumb, Material UI Breadcrumbs, Vuetify v-breadcrumbs
 * - nav[aria-label] + ol、現在地に aria-current="page"
 * - maxItems を超えると先頭・末尾を残して「…」に折りたたむ
 */

import { ReactNode, useState } from "react";

/** javascript: などの危険なスキームを除く（href がデータ由来でも XSS にならないように）。相対パスと http(s)・mailto・tel だけ通す。 */
const safeHref = (href?: string) => {
  if (href === undefined) return undefined;
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(href.replace(/[\u0000-\u0020]/g, ""));
  return !m || /^(https?|mailto|tel)$/i.test(m[1]!) ? href : undefined;
};

export interface BreadcrumbItem {
  label: ReactNode;
  href?: string;
  onClick?: () => void;
}

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  maxItems?: number;
  separator?: ReactNode;
  className?: string;
}

export function Breadcrumb({ items, maxItems = 4, separator = "/", className = "" }: BreadcrumbProps) {
  const [expanded, setExpanded] = useState(false);
  const limit = Math.max(3, maxItems); // 先頭・省略・末尾の最小 3 要素
  const collapsed = !expanded && items.length > limit;
  const visible: (BreadcrumbItem | "ellipsis")[] = collapsed ? [items[0], "ellipsis", ...items.slice(-(limit - 2))] : items;

  return (
    <nav aria-label="パンくずリスト" className={className}>
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-slate-500">
        {visible.map((item, i) => {
          const isLast = i === visible.length - 1;
          return (
            <li key={i} className="flex items-center gap-1.5">
              {item === "ellipsis" ? (
                <button type="button" aria-label="省略された階層を表示" onClick={() => setExpanded(true)} className="rounded px-1 hover:bg-slate-100 hover:text-slate-700">
                  …
                </button>
              ) : isLast ? (
                <span aria-current="page" className="font-medium text-slate-900">
                  {item.label}
                </span>
              ) : item.href ? (
                <a href={safeHref(item.href)} className="hover:text-slate-900 hover:underline">
                  {item.label}
                </a>
              ) : (
                <button type="button" onClick={item.onClick} className="hover:text-slate-900 hover:underline">
                  {item.label}
                </button>
              )}
              {!isLast && (
                <span aria-hidden="true" className="text-slate-300">
                  {separator}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
