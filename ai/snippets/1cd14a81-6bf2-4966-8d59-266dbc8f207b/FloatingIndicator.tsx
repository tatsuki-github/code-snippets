/**
 * FloatingIndicator — 選択中の要素の位置・大きさへ滑って動く背景（ハイライト）と、それを使ったタブ（AnimatedTabs）
 *
 * 設計参考: Mantine FloatingIndicator, Aceternity UI Animated Tabs
 * - target（選択中の要素）と parent（position: relative の親）を渡すと、親から見た位置を測って絶対配置する
 * - 初回は動かさずに置き、以降の移動だけ transform / width / height を transition する（reduced-motion では動かさない）
 * - 大きさの変化は ResizeObserver（あれば）と window の resize で測り直す。いずれも外れるときに解除する
 * - AnimatedTabs は role="tablist" / "tab" / "tabpanel"。矢印キー・Home/End で移動して即選択（自動アクティベーション）
 */

import {
  CSSProperties,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** 親から見た target の位置。親の枠線（clientLeft/Top）とスクロール量を考慮する */
export function relativeRect(
  target: RectLike,
  parent: RectLike,
  parentBorder = { left: 0, top: 0 },
  parentScroll = { left: 0, top: 0 },
): RectLike {
  return {
    left: target.left - parent.left - parentBorder.left + parentScroll.left,
    top: target.top - parent.top - parentBorder.top + parentScroll.top,
    width: target.width,
    height: target.height,
  };
}

export interface FloatingIndicatorProps {
  target: HTMLElement | null;
  parent: HTMLElement | null;
  /** 移動の時間（ms） */
  transitionDuration?: number;
  className?: string;
  style?: CSSProperties;
  /** 動く枠の中に置く飾り（下線など） */
  children?: ReactNode;
}

export function FloatingIndicator({
  target,
  parent,
  transitionDuration = 250,
  className,
  style,
  children,
}: FloatingIndicatorProps) {
  const [rect, setRect] = useState<RectLike | null>(null);
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (!target || !parent) {
      setRect(null);
      return;
    }
    const measure = () => {
      const t = target.getBoundingClientRect();
      const p = parent.getBoundingClientRect();
      setRect(
        relativeRect(
          t,
          p,
          { left: parent.clientLeft, top: parent.clientTop },
          { left: parent.scrollLeft, top: parent.scrollTop },
        ),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(measure);
      ro.observe(target);
      ro.observe(parent);
    }
    return () => {
      window.removeEventListener("resize", measure);
      ro?.disconnect();
    };
  }, [target, parent]);

  // 最初に置いた後から transition を有効にする（初回に左上から滑ってこない）
  useEffect(() => {
    if (!rect || animate) return;
    const raf =
      typeof requestAnimationFrame === "function"
        ? requestAnimationFrame(() => setAnimate(true))
        : 0;
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [rect, animate]);

  return (
    <span
      aria-hidden="true"
      data-floating-indicator=""
      className={cx(
        "pointer-events-none absolute left-0 top-0",
        animate &&
          "transition-[transform,width,height] ease-out motion-reduce:transition-none",
        className,
      )}
      style={{
        transform: rect
          ? `translate(${rect.left}px, ${rect.top}px)`
          : undefined,
        width: rect?.width ?? 0,
        height: rect?.height ?? 0,
        opacity: rect ? 1 : 0,
        transitionDuration: `${transitionDuration}ms`,
        ...style,
      }}
    >
      {children}
    </span>
  );
}

/* ---------------- AnimatedTabs ---------------- */

export interface AnimatedTab {
  value: string;
  label: ReactNode;
  content: ReactNode;
  disabled?: boolean;
}

export interface AnimatedTabsProps {
  tabs: AnimatedTab[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  "aria-label"?: string;
  /** pill: 背景が動く、underline: 下線が動く */
  variant?: "pill" | "underline";
  className?: string;
}

export function AnimatedTabs({
  tabs,
  value,
  defaultValue,
  onValueChange,
  "aria-label": ariaLabel,
  variant = "pill",
  className,
}: AnimatedTabsProps) {
  const id = useId();
  const [inner, setInner] = useState(
    defaultValue ?? tabs.find((t) => !t.disabled)?.value,
  );
  const selected = value ?? inner;
  const [list, setList] = useState<HTMLDivElement | null>(null);
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    setTarget(selected ? (refs.current[selected] ?? null) : null);
  }, [selected, tabs]);

  function choose(v: string) {
    if (value === undefined) setInner(v);
    onValueChange?.(v);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const enabled = tabs
      .map((t, i) => (t.disabled ? -1 : i))
      .filter((i) => i >= 0);
    const pos = enabled.indexOf(index);
    let next: number | undefined;
    if (e.key === "ArrowRight") next = enabled[(pos + 1) % enabled.length];
    else if (e.key === "ArrowLeft")
      next = enabled[(pos - 1 + enabled.length) % enabled.length];
    else if (e.key === "Home") next = enabled[0];
    else if (e.key === "End") next = enabled[enabled.length - 1];
    if (next === undefined) return;
    e.preventDefault();
    const t = tabs[next];
    choose(t.value);
    refs.current[t.value]?.focus();
  }

  return (
    <div className={className}>
      <div
        ref={setList}
        role="tablist"
        aria-label={ariaLabel}
        className={cx(
          "relative inline-flex",
          variant === "pill"
            ? "gap-1 rounded-full bg-slate-100 p-1"
            : "gap-4 border-b border-slate-200",
        )}
      >
        <FloatingIndicator
          target={target}
          parent={list}
          className={
            variant === "pill" ? "rounded-full bg-white shadow-sm" : undefined
          }
        >
          {variant === "underline" && (
            <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-slate-900" />
          )}
        </FloatingIndicator>
        {tabs.map((t, i) => {
          const isSel = t.value === selected;
          return (
            <button
              key={t.value}
              ref={(el) => {
                refs.current[t.value] = el;
              }}
              id={`${id}-tab-${i}`}
              type="button"
              role="tab"
              aria-selected={isSel}
              aria-controls={`${id}-panel-${i}`}
              tabIndex={isSel ? 0 : -1}
              disabled={t.disabled}
              onClick={() => choose(t.value)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cx(
                "relative z-10 whitespace-nowrap text-sm font-medium transition-colors motion-reduce:transition-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-40",
                variant === "pill"
                  ? "rounded-full px-4 py-1.5"
                  : "px-1 pb-2 pt-1",
                isSel
                  ? "text-slate-900"
                  : "text-slate-500 hover:text-slate-700",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.value}
          id={`${id}-panel-${i}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${i}`}
          hidden={t.value !== selected}
          tabIndex={0}
          className="mt-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
