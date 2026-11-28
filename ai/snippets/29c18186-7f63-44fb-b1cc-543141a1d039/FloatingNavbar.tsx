/**
 * FloatingNavbar — スクロールに反応して隠れる・縮むナビゲーションバーと、ホバーで広がるメニュー
 *
 * 設計参考: Aceternity Floating Navbar, Aceternity Resizable Navbar, Aceternity Navbar Menu
 * - FloatingNavbar: 下へスクロールすると上に隠れ、上へ戻すと現れる（判定は純粋関数 nextNavbarVisible）
 * - ResizableNavbar: 一定量スクロールすると幅が縮んで角丸の浮いたバーになる。狭い画面ではメニューボタンで開閉
 * - NavbarMenu: 項目にホバー・フォーカスすると下にパネルが広がる。Esc で閉じ、ボタンは aria-expanded を持つ
 * - スクロールは passive リスナー＋rAF で間引く。scrollContainer を渡すとページではなくその要素を見る
 * - header / nav ランドマーク、今のページは aria-current="page"。reduced-motion では動きを付けない
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

type ScrollRoot = { current: HTMLElement | null };

export interface NavLinkItem {
  label: string;
  href: string;
  icon?: ReactNode;
}

/** 直前と今のスクロール位置から、バーを表示するかどうか */
export function nextNavbarVisible(
  prevY: number,
  y: number,
  visible: boolean,
  threshold = 6,
  topOffset = 40,
): boolean {
  if (y <= topOffset) return true;
  if (y - prevY > threshold) return false;
  if (prevY - y > threshold) return true;
  return visible;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    )
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(!!mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** スクロール位置を passive リスナー＋rAF で受け取る */
function useScrollY(root: ScrollRoot | undefined, onY: (y: number) => void) {
  const cb = useRef(onY);
  cb.current = onY;
  useEffect(() => {
    const el = root?.current ?? null;
    const target: HTMLElement | Window = el ?? window;
    let raf = 0;
    const read = () => {
      raf = 0;
      cb.current(el ? el.scrollTop : window.scrollY);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    target.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      target.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [root]);
}

const isCurrent = (href: string, current?: string) =>
  current !== undefined && href === current ? ("page" as const) : undefined;

interface FloatingNavbarProps {
  items: NavLinkItem[];
  currentHref?: string;
  /** 右端のボタンなど */
  action?: ReactNode;
  scrollContainer?: ScrollRoot;
  /** fixed（ページ上端に固定）か sticky（親の中で貼り付く） */
  position?: "fixed" | "sticky";
  "aria-label"?: string;
  className?: string;
}

export function FloatingNavbar({
  items,
  currentHref,
  action,
  scrollContainer,
  position = "fixed",
  "aria-label": ariaLabel = "メイン",
  className = "",
}: FloatingNavbarProps) {
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(true);
  const prev = useRef(0);
  useScrollY(scrollContainer, (y) => {
    setVisible((v) => nextNavbarVisible(prev.current, y, v));
    prev.current = y;
  });

  return (
    <header
      data-visible={visible}
      // キーボードで中に入ったら必ず見せる
      onFocus={() => setVisible(true)}
      className={[
        position === "fixed" ? "fixed inset-x-0 top-4" : "sticky top-3",
        "z-40 flex justify-center px-4",
        className,
      ].join(" ")}
      style={{
        transform: visible ? "none" : "translateY(-160%)",
        opacity: visible ? 1 : 0,
        transition: reduced
          ? undefined
          : "transform 250ms ease, opacity 250ms ease",
      }}
    >
      <nav
        aria-label={ariaLabel}
        className="flex items-center gap-1 rounded-full border border-slate-200 bg-white/90 py-1.5 pl-3 pr-1.5 shadow-lg backdrop-blur"
      >
        <ul className="flex items-center gap-1">
          {items.map((it) => (
            <li key={it.href}>
              <a
                href={it.href}
                aria-current={isCurrent(it.href, currentHref)}
                className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-slate-600 hover:text-slate-900 aria-[current=page]:bg-slate-100 aria-[current=page]:font-semibold aria-[current=page]:text-slate-900"
              >
                {it.icon && (
                  <span aria-hidden="true" className="sm:hidden">
                    {it.icon}
                  </span>
                )}
                <span className={it.icon ? "hidden sm:inline" : undefined}>
                  {it.label}
                </span>
                {it.icon && (
                  <span className="sr-only sm:hidden">{it.label}</span>
                )}
              </a>
            </li>
          ))}
        </ul>
        {action}
      </nav>
    </header>
  );
}

/** スクロール量がしきい値を超えたか */
export const isScrolledPast = (y: number, threshold: number) => y > threshold;

interface ResizableNavbarProps {
  logo: ReactNode;
  items: NavLinkItem[];
  currentHref?: string;
  action?: ReactNode;
  threshold?: number;
  scrollContainer?: ScrollRoot;
  position?: "fixed" | "sticky";
  "aria-label"?: string;
  className?: string;
}

export function ResizableNavbar({
  logo,
  items,
  currentHref,
  action,
  threshold = 80,
  scrollContainer,
  position = "fixed",
  "aria-label": ariaLabel = "メイン",
  className = "",
}: ResizableNavbarProps) {
  const reduced = useReducedMotion();
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  useScrollY(scrollContainer, (y) => setCompact(isScrolledPast(y, threshold)));

  const link = (it: NavLinkItem) => (
    <a
      href={it.href}
      aria-current={isCurrent(it.href, currentHref)}
      className="block rounded-full px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 aria-[current=page]:font-semibold aria-[current=page]:text-slate-900"
    >
      {it.label}
    </a>
  );

  return (
    <header
      data-compact={compact}
      className={[
        position === "fixed" ? "fixed inset-x-0 top-0" : "sticky top-0",
        "z-40 px-3 pt-2",
        className,
      ].join(" ")}
    >
      <div
        className={[
          "mx-auto flex items-center justify-between gap-4 px-4 py-2",
          compact
            ? "rounded-full border border-slate-200 bg-white/85 shadow-lg backdrop-blur"
            : "bg-transparent",
        ].join(" ")}
        style={{
          maxWidth: compact ? 760 : 1120,
          marginTop: compact ? 8 : 0,
          transition: reduced
            ? undefined
            : "max-width 300ms ease, margin 300ms ease, background-color 300ms ease, box-shadow 300ms ease",
        }}
      >
        <div className="shrink-0">{logo}</div>
        <nav aria-label={ariaLabel} className="hidden md:block">
          <ul className="flex items-center gap-1">
            {items.map((it) => (
              <li key={it.href}>{link(it)}</li>
            ))}
          </ul>
        </nav>
        <div className="flex items-center gap-2">
          {action && <div className="hidden md:block">{action}</div>}
          <button
            type="button"
            className="rounded-md p-2 text-slate-700 hover:bg-slate-100 md:hidden"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "メニューを閉じる" : "メニューを開く"}
            onClick={() => setOpen((v) => !v)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              {open ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
        </div>
      </div>
      <nav
        id={menuId}
        aria-label={`${ariaLabel}（モバイル）`}
        hidden={!open}
        className="mx-auto mt-2 max-w-md rounded-2xl border border-slate-200 bg-white p-2 shadow-lg md:hidden"
      >
        <ul>
          {items.map((it) => (
            <li key={it.href} onClick={() => setOpen(false)}>
              {link(it)}
            </li>
          ))}
        </ul>
        {action && (
          <div className="border-t border-slate-100 p-2">{action}</div>
        )}
      </nav>
    </header>
  );
}

export interface NavbarMenuGroup {
  label: string;
  items: { label: string; href: string; description?: string }[];
}

interface NavbarMenuProps {
  menus: NavbarMenuGroup[];
  "aria-label"?: string;
  className?: string;
}

export function NavbarMenu({
  menus,
  "aria-label": ariaLabel = "メニュー",
  className = "",
}: NavbarMenuProps) {
  const reduced = useReducedMotion();
  const [active, setActive] = useState<number | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const baseId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const hoverOpened = useRef(false);

  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const open = (i: number) => {
    clearTimeout(closeTimer.current);
    setActive(i);
  };
  const scheduleClose = () => {
    hoverOpened.current = false;
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setActive(null), 150);
  };

  return (
    <nav
      aria-label={ariaLabel}
      className={["relative inline-block", className].join(" ")}
      onMouseLeave={scheduleClose}
      onKeyDown={(e) => {
        if (e.key === "Escape" && active !== null) {
          buttons.current[active]?.focus();
          setActive(null);
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setActive(null);
      }}
    >
      <ul className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1.5 shadow-sm">
        {menus.map((m, i) => (
          <li
            key={m.label}
            onMouseEnter={() => {
              hoverOpened.current = true;
              open(i);
            }}
          >
            <button
              type="button"
              ref={(el) => {
                buttons.current[i] = el;
              }}
              aria-expanded={active === i}
              aria-controls={active === i ? `${baseId}-panel-${i}` : undefined}
              onClick={() => {
                // ホバーで開いた直後のクリックは閉じない（マウスで押した人のため）
                if (hoverOpened.current) {
                  hoverOpened.current = false;
                  setActive(i);
                } else setActive((a) => (a === i ? null : i));
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  open(i);
                  requestAnimationFrame(() =>
                    document
                      .getElementById(`${baseId}-panel-${i}`)
                      ?.querySelector("a")
                      ?.focus(),
                  );
                }
              }}
              className="rounded-full px-3 py-1.5 text-sm text-slate-700 hover:text-slate-950 aria-expanded:bg-slate-100"
            >
              {m.label}
            </button>
          </li>
        ))}
      </ul>
      {active !== null && menus[active] && (
        <div
          id={`${baseId}-panel-${active}`}
          onMouseEnter={() => open(active)}
          className="absolute left-1/2 top-full z-30 w-max min-w-[16rem] -translate-x-1/2 pt-3"
          style={{
            animation: reduced ? undefined : "navmenu-in 160ms ease-out",
          }}
        >
          <style>{`@keyframes navmenu-in{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}`}</style>
          <ul className="grid gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
            {menus[active].items.map((it) => (
              <li key={it.href}>
                <a
                  href={it.href}
                  className="block rounded-lg px-3 py-2 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none"
                >
                  <span className="block text-sm font-medium text-slate-900">
                    {it.label}
                  </span>
                  {it.description && (
                    <span className="block text-xs text-slate-500">
                      {it.description}
                    </span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </nav>
  );
}
