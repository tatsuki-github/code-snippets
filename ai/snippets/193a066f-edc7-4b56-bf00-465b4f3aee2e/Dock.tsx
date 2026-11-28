/**
 * Dock — macOS 風のドック（カーソルに近いアイコンほど大きくなるアプリ切り替えバー）
 *
 * 設計参考: Magic UI Dock, Aceternity Floating Dock
 * - 拡大率はカーソルとアイコン中心の距離から純粋関数 dockScale で求める（範囲外は等倍、中心で最大）
 * - nav ランドマークの中に並べ、今いる項目は aria-current="page"。ホバー・フォーカスで名前のラベルを出す
 * - FloatingDock は狭い画面（md 未満）では 1 つのボタンに折りたたみ、押すと縦に開く（aria-expanded）
 * - prefers-reduced-motion では拡大しない。mousemove はコンテナ 1 か所で受け、rAF でまとめて反映する
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export interface DockItem {
  id: string;
  label: string;
  icon: ReactNode;
  href?: string;
  onClick?: () => void;
  active?: boolean;
}

/** カーソルからの距離 distance(px) に対する拡大率。range 以上離れると 1、中心で magnification */
export function dockScale(
  distance: number,
  magnification = 1.8,
  range = 120,
): number {
  const d = Math.abs(distance);
  if (!(range > 0) || d >= range) return 1;
  // cos 曲線で滑らかに減衰させる
  return 1 + (magnification - 1) * Math.cos((d / range) * (Math.PI / 2));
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

interface DockProps {
  items: DockItem[];
  "aria-label"?: string;
  /** 通常時のアイコンの一辺(px) */
  size?: number;
  magnification?: number;
  range?: number;
  className?: string;
}

export function Dock({
  items,
  "aria-label": ariaLabel = "ドック",
  size = 44,
  magnification = 1.8,
  range = 120,
  className = "",
}: DockProps) {
  const reduced = useReducedMotion();
  const refs = useRef<(HTMLElement | null)[]>([]);
  const [mouseX, setMouseX] = useState<number | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [centers, setCenters] = useState<number[]>([]);
  const raf = useRef(0);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const onMove = (x: number) => {
    if (reduced) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      setCenters(
        refs.current.map((el) => {
          if (!el) return 0;
          const r = el.getBoundingClientRect();
          return r.left + r.width / 2;
        }),
      );
      setMouseX(x);
    });
  };

  return (
    <nav aria-label={ariaLabel} className={className}>
      <ul
        className="flex items-end gap-2 rounded-2xl border border-white/40 bg-white/70 px-3 pb-2 pt-2 shadow-lg backdrop-blur"
        style={{ height: size + 16 }}
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => {
          cancelAnimationFrame(raf.current);
          setMouseX(null);
        }}
      >
        {items.map((item, i) => {
          const scale =
            mouseX === null || reduced
              ? 1
              : dockScale(mouseX - (centers[i] ?? 0), magnification, range);
          const px = Math.round(size * scale);
          const showLabel =
            focused === item.id ||
            (mouseX !== null && scale > 1 + (magnification - 1) * 0.7);
          const inner = (
            <>
              <span
                aria-hidden="true"
                className="flex h-full w-full items-center justify-center [&>svg]:h-1/2 [&>svg]:w-1/2"
              >
                {item.icon}
              </span>
              <span
                role="presentation"
                className={[
                  "pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-0.5 text-xs text-white transition-opacity",
                  showLabel ? "opacity-100" : "opacity-0",
                ].join(" ")}
              >
                {item.label}
              </span>
              {item.active && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-slate-700"
                />
              )}
            </>
          );
          const common = {
            "aria-label": item.label,
            "aria-current": item.active ? ("page" as const) : undefined,
            onFocus: () => setFocused(item.id),
            onBlur: () => setFocused(null),
            className:
              "relative flex items-center justify-center rounded-xl bg-gradient-to-b from-slate-100 to-slate-200 text-slate-700 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
            style: {
              width: px,
              height: px,
              transition: reduced
                ? undefined
                : "width 80ms ease-out, height 80ms ease-out",
            },
          };
          return (
            <li key={item.id} className="flex items-end">
              {item.href ? (
                <a
                  href={item.href}
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  onClick={item.onClick}
                  {...common}
                >
                  {inner}
                </a>
              ) : (
                <button
                  type="button"
                  ref={(el) => {
                    refs.current[i] = el;
                  }}
                  onClick={item.onClick}
                  {...common}
                >
                  {inner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

interface FloatingDockProps extends DockProps {
  /** 折りたたみボタンの読み上げ名 */
  toggleLabel?: string;
}

/** 広い画面では Dock、狭い画面では折りたたみボタン＋縦リスト */
export function FloatingDock({
  items,
  toggleLabel = "メニュー",
  className = "",
  ...rest
}: FloatingDockProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();

  return (
    <div className={className}>
      <div className="hidden md:block">
        <Dock items={items} {...rest} />
      </div>
      <nav
        aria-label={rest["aria-label"] ?? "ドック"}
        className="relative md:hidden"
      >
        {open && (
          <ul
            id={listId}
            className="absolute bottom-full mb-2 flex flex-col gap-2"
          >
            {items.map((item, i) => (
              <li
                key={item.id}
                style={{
                  animation: `dock-pop 160ms ease-out ${(items.length - i) * 30}ms both`,
                }}
              >
                {item.href ? (
                  <a
                    href={item.href}
                    onClick={item.onClick}
                    aria-current={item.active ? "page" : undefined}
                    className="flex items-center gap-2 rounded-full bg-white px-3 py-2 text-sm text-slate-700 shadow"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-5 w-5 items-center justify-center"
                    >
                      {item.icon}
                    </span>
                    {item.label}
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      item.onClick?.();
                      setOpen(false);
                    }}
                    aria-current={item.active ? "page" : undefined}
                    className="flex items-center gap-2 rounded-full bg-white px-3 py-2 text-sm text-slate-700 shadow"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-5 w-5 items-center justify-center"
                    >
                      {item.icon}
                    </span>
                    {item.label}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-label={toggleLabel}
          onClick={() => setOpen((v) => !v)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-700 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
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
        <style>{`@keyframes dock-pop{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion: reduce){[style*="dock-pop"]{animation:none!important}}`}</style>
      </nav>
    </div>
  );
}
