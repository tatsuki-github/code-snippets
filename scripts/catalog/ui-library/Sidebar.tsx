/**
 * Sidebar — グループ・アイコン・折りたたみ対応のサイドナビゲーション
 *
 * 設計参考: shadcn/ui Sidebar, Material UI Drawer(permanent), Vuetify v-navigation-drawer(rail)
 * - collapsed で幅 4rem のアイコンレール表示。title 属性でラベルを補う
 * - 現在地は aria-current="page"
 */

import { ReactNode } from "react";

export interface SidebarItem {
  value: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}

export interface SidebarGroup {
  heading?: string;
  items: SidebarItem[];
}

interface SidebarProps {
  groups: SidebarGroup[];
  value: string;
  onChange: (value: string) => void;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  header?: ReactNode;
  className?: string;
}

export function Sidebar({ groups, value, onChange, collapsed = false, onToggleCollapsed, header, className = "" }: SidebarProps) {
  return (
    <nav aria-label="サイドナビゲーション" className={["flex h-full flex-col border-r border-slate-200 bg-white transition-[width] duration-200", collapsed ? "w-16" : "w-60", className].join(" ")}>
      {header && <div className={["border-b border-slate-200 px-4 py-4 font-semibold text-slate-900", collapsed ? "text-center" : ""].join(" ")}>{collapsed ? "◆" : header}</div>}
      <div className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.heading && !collapsed && <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.heading}</p>}
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const active = item.value === value;
                return (
                  <li key={item.value}>
                    <button
                      type="button"
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      onClick={() => onChange(item.value)}
                      className={["flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500", active ? "bg-blue-50 font-medium text-blue-700" : "text-slate-600 hover:bg-slate-100", collapsed ? "justify-center" : ""].join(" ")}
                    >
                      <span aria-hidden="true" className="relative text-lg leading-none">
                        {item.icon}
                        {collapsed && item.badge ? <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" /> : null}
                      </span>
                      {!collapsed && <span className="flex-1 truncate text-left">{item.label}</span>}
                      {!collapsed && item.badge ? <span className="rounded-full bg-red-100 px-2 text-xs font-semibold text-red-700">{item.badge}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {onToggleCollapsed && (
        <button type="button" onClick={onToggleCollapsed} aria-label={collapsed ? "サイドバーを開く" : "サイドバーを閉じる"} aria-expanded={!collapsed} className="border-t border-slate-200 px-4 py-3 text-sm text-slate-500 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500">
          {collapsed ? "»" : "« 折りたたむ"}
        </button>
      )}
    </nav>
  );
}
