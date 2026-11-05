/**
 * BottomNavigation — モバイル向け下部ナビゲーション
 *
 * 設計参考: Material UI BottomNavigation, Vuetify v-bottom-navigation
 * - 3〜5 項目向け。現在地に aria-current="page"、バッジ表示に対応
 * - 画面下固定（fixed=true）またはコンテナ内表示を選べる。safe-area に対応
 */

import { ReactNode } from "react";

export interface NavItem {
  value: string;
  label: string;
  icon: ReactNode;
  badge?: number;
}

interface BottomNavigationProps {
  items: NavItem[];
  value: string;
  onChange: (value: string) => void;
  fixed?: boolean;
  className?: string;
}

export function BottomNavigation({ items, value, onChange, fixed = false, className = "" }: BottomNavigationProps) {
  return (
    <nav aria-label="メインナビゲーション" className={[fixed ? "fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]" : "", "border-t border-slate-200 bg-white", className].join(" ")}>
      <ul className="mx-auto flex max-w-xl">
        {items.map((item) => {
          const active = item.value === value;
          return (
            <li key={item.value} className="flex-1">
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onChange(item.value)}
                className={["flex w-full flex-col items-center gap-0.5 px-2 py-2 text-xs focus:outline-none focus-visible:bg-slate-100", active ? "font-semibold text-blue-600" : "text-slate-500 hover:text-slate-700"].join(" ")}
              >
                <span className="relative text-xl leading-none" aria-hidden="true">
                  {item.icon}
                  {item.badge ? <span className="absolute -right-2 -top-1.5 min-w-[1rem] rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">{item.badge > 99 ? "99+" : item.badge}</span> : null}
                </span>
                {item.label}
                {item.badge ? <span className="sr-only">（未読 {item.badge} 件）</span> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
