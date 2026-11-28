/**
 * ExpandableCards — 一覧のカードを押すと、拡大した詳細がその場に開くカード一覧
 *
 * 設計参考: Aceternity UI Expandable Cards
 * - 一覧の各カードは本物の <button>（aria-haspopup="dialog"）。開くと role="dialog" aria-modal の詳細を重ねる（portal は使わない）
 * - Esc・外側（背景）のクリック・閉じるボタンで閉じ、閉じたら押したカードへフォーカスを戻す
 * - 開いている間は Tab を詳細の中で循環させ（focusTrapIndex）、背後のスクロールを止める
 * - 開くときの拡大は CSS アニメーション。prefers-reduced-motion では拡大せずに表示する
 */

import {
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export interface ExpandableCardItem {
  id: string;
  title: string;
  description?: string;
  /** 画像の URL（data URI 可） */
  src?: string;
  /** 詳細の本文 */
  content: ReactNode;
  /** 詳細の下に出す操作（リンクなど） */
  action?: ReactNode;
}

/** Tab / Shift+Tab で次にフォーカスする位置（端で反対側へ回る） */
export function focusTrapIndex(
  current: number,
  count: number,
  backwards: boolean,
): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? -1 : 1) + count) % count;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ExpandableCardsProps {
  items: ExpandableCardItem[];
  className?: string;
  "aria-label"?: string;
}

export function ExpandableCards({
  items,
  className,
  "aria-label": ariaLabel,
}: ExpandableCardsProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastOpened = useRef<string | null>(null);
  const baseId = useId();
  const open = items.find((it) => it.id === openId) ?? null;

  useEffect(() => {
    if (openId === null) return;
    lastOpened.current = openId;
    closeRef.current?.focus();
    const body = document.body;
    const prev = body.style.overflow;
    body.style.overflow = "hidden";
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  useEffect(() => {
    if (openId === null && lastOpened.current) {
      triggers.current.get(lastOpened.current)?.focus();
      lastOpened.current = null;
    }
  }, [openId]);

  const trap = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Tab" || !dialogRef.current) return;
    const nodes = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
    );
    if (!nodes.length) return;
    e.preventDefault();
    const next = focusTrapIndex(
      nodes.indexOf(document.activeElement as HTMLElement),
      nodes.length,
      e.shiftKey,
    );
    nodes[next]?.focus();
  };

  return (
    <div className={className}>
      <style>{`@keyframes xcards-in{from{opacity:0;transform:scale(.92)}to{opacity:1;transform:none}}@keyframes xcards-fade{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion: reduce){[data-xcards-anim]{animation:none!important}}`}</style>
      <ul
        aria-label={ariaLabel}
        className="mx-auto flex max-w-2xl list-none flex-col gap-3 p-0"
      >
        {items.map((it) => (
          <li key={it.id}>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={openId === it.id}
              ref={(el) => {
                if (el) triggers.current.set(it.id, el);
                else triggers.current.delete(it.id);
              }}
              onClick={() => setOpenId(it.id)}
              className="flex w-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
            >
              {it.src && (
                <img
                  src={it.src}
                  alt=""
                  className="h-14 w-14 shrink-0 rounded-lg object-cover"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900">
                  {it.title}
                </span>
                {it.description && (
                  <span className="block truncate text-sm text-slate-500">
                    {it.description}
                  </span>
                )}
              </span>
              <span
                aria-hidden="true"
                className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
              >
                開く
              </span>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <div
          data-xcards-anim=""
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          style={{ animation: "xcards-fade .2s ease-out" }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpenId(null);
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={`${baseId}-title`}
            aria-describedby={open.description ? `${baseId}-desc` : undefined}
            data-xcards-anim=""
            onKeyDown={trap}
            className="relative max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl bg-white shadow-2xl"
            style={{ animation: "xcards-in .25s ease-out" }}
          >
            {open.src && (
              <img src={open.src} alt="" className="h-56 w-full object-cover" />
            )}
            <div className="p-5">
              <h2
                id={`${baseId}-title`}
                className="text-xl font-bold text-slate-900"
              >
                {open.title}
              </h2>
              {open.description && (
                <p
                  id={`${baseId}-desc`}
                  className="mt-1 text-sm text-slate-500"
                >
                  {open.description}
                </p>
              )}
              <div className="mt-4 text-sm leading-relaxed text-slate-700">
                {open.content}
              </div>
              {open.action && <div className="mt-5">{open.action}</div>}
            </div>
            <button
              ref={closeRef}
              type="button"
              aria-label="閉じる"
              onClick={() => setOpenId(null)}
              className={cx(
                "absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500",
              )}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
