/**
 * NavigationMenu — サイト上部のメガメニュー（リンク集のパネルを開くナビゲーション）
 *
 * 設計参考: shadcn/ui NavigationMenu, Ant Design Menu(mode="horizontal")
 * - ホバーで少し待ってから開き、離れてから少し待って閉じる（斜めにマウスを動かしても閉じない）
 * - クリック / Enter / Space で開閉、↓ でパネル内の最初のリンクへ、Esc で閉じてボタンへ復帰
 * - メニューではなくナビゲーションなので role="menu" は使わず、nav + ボタン（aria-expanded）+ リンクで構成する
 * - パネルの外へフォーカスが移ったら閉じる。直接リンク（items なし）も並べられる
 */

import { FocusEvent, KeyboardEvent, useEffect, useId, useRef, useState } from "react";

export interface NavLink {
  label: string;
  href: string;
  description?: string;
}

export interface NavSection {
  label: string;
  /** 直接リンク（パネルなし） */
  href?: string;
  /** パネルに並べるリンク */
  items?: NavLink[];
  /** パネルの列数（既定 2） */
  columns?: 1 | 2 | 3;
}

interface NavigationMenuProps {
  sections: NavSection[];
  "aria-label"?: string;
  /** ホバーで開くまでの待ち時間（ms） */
  openDelay?: number;
  /** ホバーが外れて閉じるまでの待ち時間（ms） */
  closeDelay?: number;
  /** 現在のパス。一致するリンクに aria-current="page" を付ける */
  currentPath?: string;
}

const COLS = { 1: "grid-cols-1", 2: "sm:grid-cols-2", 3: "sm:grid-cols-3" } as const;

export function NavigationMenu({ sections, "aria-label": ariaLabel = "メインメニュー", openDelay = 150, closeDelay = 250, currentPath }: NavigationMenuProps) {
  const baseId = useId();
  const [open, setOpen] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function schedule(next: number | null, delay: number) {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(next), delay);
  }

  function onButtonKeyDown(e: KeyboardEvent, i: number) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(i);
      // パネルが描画されてからフォーカスする
      setTimeout(() => panelRefs.current[i]?.querySelector<HTMLAnchorElement>("a")?.focus(), 0);
    } else if (e.key === "Escape") setOpen(null);
  }

  function onPanelKeyDown(e: KeyboardEvent, i: number) {
    const links = Array.from(panelRefs.current[i]?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    const pos = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (e.key === "Escape") {
      setOpen(null);
      buttonRefs.current[i]?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowRight") links[(pos + 1) % links.length]?.focus();
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") links[(pos - 1 + links.length) % links.length]?.focus();
    else return;
    e.preventDefault();
  }

  function onBlur(e: FocusEvent<HTMLLIElement>) {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen((cur) => (cur === null ? cur : null));
  }

  const linkClass = "rounded-md px-3 py-2 text-sm font-medium text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-blue-500";

  return (
    <nav aria-label={ariaLabel} className="relative">
      <ul className="flex flex-wrap items-center gap-1">
        {sections.map((s, i) => {
          if (!s.items) {
            return (
              <li key={s.label}>
                <a href={s.href} aria-current={currentPath === s.href ? "page" : undefined} className={["block", linkClass].join(" ")}>
                  {s.label}
                </a>
              </li>
            );
          }
          const isOpen = open === i;
          const panelId = `${baseId}-p${i}`;
          return (
            <li key={s.label} className="relative" onMouseEnter={() => schedule(i, open === null ? openDelay : 0)} onMouseLeave={() => schedule(null, closeDelay)} onBlur={onBlur}>
              <button
                ref={(el) => {
                  buttonRefs.current[i] = el;
                }}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => {
                  clearTimeout(timer.current);
                  setOpen(isOpen ? null : i);
                }}
                onKeyDown={(e) => onButtonKeyDown(e, i)}
                className={["inline-flex items-center gap-1", linkClass, isOpen ? "bg-slate-100" : ""].join(" ")}
              >
                {s.label}
                <span aria-hidden className={["text-xs transition-transform", isOpen ? "rotate-180" : ""].join(" ")}>
                  ▾
                </span>
              </button>
              <div
                ref={(el) => {
                  panelRefs.current[i] = el;
                }}
                id={panelId}
                hidden={!isOpen}
                onKeyDown={(e) => onPanelKeyDown(e, i)}
                className="absolute left-0 top-full z-50 mt-2 w-[min(36rem,calc(100vw-2rem))] rounded-lg border border-slate-200 bg-white p-3 shadow-lg"
              >
                <ul className={["grid gap-1", COLS[s.columns ?? 2]].join(" ")}>
                  {s.items.map((l) => (
                    <li key={l.href}>
                      <a
                        href={l.href}
                        aria-current={currentPath === l.href ? "page" : undefined}
                        className="block rounded-md p-3 outline-none hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-blue-500 aria-[current=page]:bg-blue-50"
                      >
                        <span className="block text-sm font-medium text-slate-900">{l.label}</span>
                        {l.description && <span className="mt-0.5 block text-xs text-slate-500">{l.description}</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
