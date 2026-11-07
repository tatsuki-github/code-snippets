import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/** javascript: などの危険なスキームを除く（href がデータ由来でも XSS にならないように）。相対パスと http(s)・mailto・tel だけ通す。 */
const safeHref = (href?: string) => {
  if (href === undefined) return undefined;
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(href.replace(/[\u0000-\u0020]/g, ""));
  return !m || /^(https?|mailto|tel)$/i.test(m[1]!) ? href : undefined;
};

export type NavItem = { label: string; href: string; icon?: ReactNode; active?: boolean };
export type DashboardLayoutProps = {
  title: string;
  nav: NavItem[];
  /** ヘッダー右側（ユーザーメニュー・通知など）。 */
  actions?: ReactNode;
  children: ReactNode;
  /** ナビのリンクを差し替える（React Router の Link など）。 */
  renderLink?: (item: NavItem, props: { className: string; onClick: () => void; "aria-current"?: "page" }) => ReactNode;
};

/** サイドバー + ヘッダー + メインの管理画面レイアウト。lg 未満ではハンバーガーで開閉するドロワーになる（Esc・背景クリックで閉じ、フォーカスを戻す）。 */
export function DashboardLayout({ title, nav, actions, children, renderLink }: DashboardLayoutProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    firstLink.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const linkClass = (active?: boolean) => `flex items-center gap-2 rounded-md px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${active ? "bg-blue-50 font-semibold text-blue-700" : "text-slate-700 hover:bg-slate-100"}`;
  const links = (
    <div ref={firstLink} className="flex flex-col gap-1">
      {nav.map((item) => {
        const props = { className: linkClass(item.active), onClick: () => setOpen(false), ...(item.active ? { "aria-current": "page" as const } : {}) };
        return renderLink ? <div key={item.href}>{renderLink(item, props)}</div> : <a key={item.href} href={safeHref(item.href)} {...props}>{item.icon}{item.label}</a>;
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">メインコンテンツへ移動</a>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-slate-200 bg-white p-4 lg:block">
        <p className="mb-4 px-3 text-lg font-bold">{title}</p>
        <nav aria-label="メインメニュー">{links}</nav>
      </aside>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" aria-hidden="true" onClick={() => { setOpen(false); button.current?.focus(); }} />}
      <aside id={menuId} className={`fixed inset-y-0 left-0 z-50 w-64 transform bg-white p-4 shadow-xl transition-transform duration-200 lg:hidden ${open ? "translate-x-0" : "-translate-x-full"}`} aria-hidden={!open} {...(!open ? { inert: true } : {})}>
        <p className="mb-4 px-3 text-lg font-bold">{title}</p>
        <nav aria-label="モバイルメニュー">{open ? links : null}</nav>
      </aside>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4">
          <button ref={button} type="button" className="rounded p-2 hover:bg-slate-100 lg:hidden" aria-label={open ? "メニューを閉じる" : "メニューを開く"} aria-expanded={open} aria-controls={menuId} onClick={() => setOpen(!open)}>
            <span aria-hidden="true">☰</span>
          </button>
          <p className="truncate font-semibold lg:hidden">{title}</p>
          <div className="ml-auto flex items-center gap-2">{actions}</div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-6xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
