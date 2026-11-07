/**
 * AppBar — ロゴ・ナビリンク・右側アクションを持つ上部バー（モバイルはメニュー展開）
 *
 * 設計参考: Material UI AppBar, Vuetify v-app-bar
 * - md 以上は横並び、未満はハンバーガーで縦に展開（aria-expanded）
 * - sticky 指定で上部固定
 */

import { ReactNode, useState } from "react";

/** javascript: などの危険なスキームを除く（href がデータ由来でも XSS にならないように）。相対パスと http(s)・mailto・tel だけ通す。 */
const safeHref = (href?: string) => {
  if (href === undefined) return undefined;
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(href.replace(/[\u0000-\u0020]/g, ""));
  return !m || /^(https?|mailto|tel)$/i.test(m[1]!) ? href : undefined;
};

export interface AppBarLink {
  value: string;
  label: string;
  href?: string;
}

interface AppBarProps {
  brand: ReactNode;
  links: AppBarLink[];
  current: string;
  onNavigate?: (value: string) => void;
  actions?: ReactNode;
  sticky?: boolean;
  className?: string;
}

export function AppBar({ brand, links, current, onNavigate, actions, sticky = false, className = "" }: AppBarProps) {
  const [open, setOpen] = useState(false);

  const linkClass = (active: boolean) => ["block rounded-md px-3 py-2 text-sm font-medium", active ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"].join(" ");

  return (
    <header className={["border-b border-slate-200 bg-white", sticky ? "sticky top-0 z-30" : "", className].join(" ")}>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <div className="text-base font-semibold text-slate-900">{brand}</div>
        <nav aria-label="メイン" className="hidden flex-1 items-center gap-1 md:flex">
          {links.map((l) => (
            <a key={l.value} href={safeHref(l.href) ?? "#"} aria-current={l.value === current ? "page" : undefined} onClick={(e) => { if (!safeHref(l.href)) e.preventDefault(); onNavigate?.(l.value); }} className={linkClass(l.value === current)}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">{actions}</div>
        <button type="button" aria-label="メニュー" aria-expanded={open} aria-controls="appbar-menu" onClick={() => setOpen(!open)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 md:hidden">
          {open ? "✕" : "☰"}
        </button>
      </div>
      {open && (
        <nav id="appbar-menu" aria-label="モバイルメニュー" className="space-y-1 border-t border-slate-200 px-4 py-3 md:hidden">
          {links.map((l) => (
            <a key={l.value} href={safeHref(l.href) ?? "#"} aria-current={l.value === current ? "page" : undefined} onClick={(e) => { if (!safeHref(l.href)) e.preventDefault(); onNavigate?.(l.value); setOpen(false); }} className={linkClass(l.value === current)}>
              {l.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}
