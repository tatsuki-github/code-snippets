/**
 * OverflowList — 横 1 行に収まるだけ並べ、残りを「+N」にまとめる一覧（担当者・タグ・パンくず）
 *
 * 設計参考: Mantine OverflowList
 * - 見えない測定用の行で各項目と「+N」の幅を測り、ResizeObserver で幅の変化に追従する
 * - 何個見せるかは純粋関数 fitCount（項目の幅・間隔・+N の幅・コンテナ幅）で決める。最低 minVisible 個は見せる
 * - 「+N」は aria-expanded 付きのボタン。押すと残りの項目をポップアップで並べ、Esc・外側クリックで閉じる
 * - 幅が測れない環境（SSR・テスト）では全部を見せる。測定用の行は aria-hidden で visibility: hidden
 */

import {
  ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

/** 収まる個数。全部入ればそのまま、入らなければ +N の幅を足しても入る最大数 */
export function fitCount(
  widths: number[],
  container: number,
  gap: number,
  overflowWidth: number,
  minVisible = 0,
): number {
  if (container <= 0 || widths.length === 0) return widths.length;
  const total =
    widths.reduce((s, w) => s + w, 0) + gap * Math.max(0, widths.length - 1);
  if (total <= container) return widths.length;
  let used = overflowWidth;
  let n = 0;
  for (const w of widths) {
    const next = used + gap + w;
    if (next > container) break;
    used = next;
    n++;
  }
  return Math.min(widths.length, Math.max(minVisible, n));
}

export interface OverflowListProps<T> {
  items: T[];
  renderItem: (item: T, index: number) => ReactNode;
  /** 「+N」の中身（既定: +N） */
  renderOverflowLabel?: (hidden: T[]) => ReactNode;
  /** 残りの一覧の 1 行（既定: renderItem） */
  renderHiddenItem?: (item: T, index: number) => ReactNode;
  getKey?: (item: T, index: number) => string;
  gap?: number;
  minVisible?: number;
  /** +N ボタンの読み上げ（既定: ほか N 件を表示） */
  overflowAriaLabel?: (count: number) => string;
  className?: string;
}

export function OverflowList<T>({
  items,
  renderItem,
  renderOverflowLabel = (h) => `+${h.length}`,
  renderHiddenItem,
  getKey = (_, i) => String(i),
  gap = 6,
  minVisible = 0,
  overflowAriaLabel = (n) => `ほか ${n} 件を表示`,
  className,
}: OverflowListProps<T>) {
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(items.length);
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const measure = measureRef.current;
    if (!root || !measure) return;
    const compute = () => {
      const nodes = [...measure.children] as HTMLElement[];
      const widths = nodes.slice(0, items.length).map((n) => n.offsetWidth);
      const overflow = nodes[items.length]?.offsetWidth ?? 0;
      setVisible(fitCount(widths, root.clientWidth, gap, overflow, minVisible));
    };
    compute();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(compute);
    ro.observe(root);
    ro.observe(measure);
    return () => ro.disconnect();
  }, [items, gap, minVisible]);

  const hidden = items.slice(visible);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (hidden.length === 0 && open) setOpen(false);
  }, [hidden.length, open]);

  const chip =
    "inline-flex h-7 shrink-0 items-center rounded-full border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700";

  return (
    <div ref={rootRef} className={cx("relative min-w-0", className)}>
      {/* 測定用（見えない・読み上げない） */}
      <div
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 flex w-max whitespace-nowrap"
        style={{ gap }}
      >
        {items.map((item, i) => (
          <div key={getKey(item, i)} className="shrink-0">
            {renderItem(item, i)}
          </div>
        ))}
        <span className={chip}>{renderOverflowLabel(items)}</span>
      </div>
      <div
        className="flex items-center overflow-hidden whitespace-nowrap"
        style={{ gap }}
      >
        {items.slice(0, visible).map((item, i) => (
          <div key={getKey(item, i)} className="shrink-0">
            {renderItem(item, i)}
          </div>
        ))}
        {hidden.length > 0 && (
          <button
            ref={buttonRef}
            type="button"
            aria-expanded={open}
            aria-controls={open ? `${id}-rest` : undefined}
            aria-label={overflowAriaLabel(hidden.length)}
            onClick={() => setOpen((o) => !o)}
            className={cx(
              chip,
              "hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
            )}
          >
            {renderOverflowLabel(hidden)}
          </button>
        )}
      </div>
      {open && hidden.length > 0 && (
        <ul
          id={`${id}-rest`}
          className="absolute right-0 top-full z-20 mt-1 flex max-h-64 min-w-40 flex-col gap-1 overflow-auto rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
        >
          {hidden.map((item, j) => (
            <li key={getKey(item, visible + j)}>
              {(renderHiddenItem ?? renderItem)(item, visible + j)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
