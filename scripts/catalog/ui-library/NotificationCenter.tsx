/**
 * NotificationCenter — ヘッダーのベル（未読数バッジ）と通知一覧のパネル
 *
 * 設計参考: GitHub / Slack の通知ベル, Material UI Badge + Popover
 * - 未読数はバッジに表示（99 を超えたら 99+）。パネルは「すべて」「未読」のタブ、各通知のクリックで既読＋遷移、「すべて既読にする」
 * - 時刻は「たった今」「5 分前」「昨日」などの相対表記（relativeTime は純粋関数）
 * - Esc・外側クリックで閉じ、ベルへフォーカスを戻す。未読数の変化は aria-live で伝える
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

export interface NotificationItem {
  id: string;
  title: string;
  body?: string;
  /** ISO 文字列またはミリ秒 */
  createdAt: string | number;
  read: boolean;
  href?: string;
  icon?: ReactNode;
}

export function relativeTime(at: string | number, now: number): string {
  const t = typeof at === "number" ? at : Date.parse(at);
  const sec = Math.round((now - t) / 1000);
  if (sec < 60) return "たった今";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 時間前`;
  const day = Math.floor(hour / 24);
  if (day === 1) return "昨日";
  if (day < 7) return `${day} 日前`;
  const d = new Date(t);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export const badgeText = (n: number) => (n > 99 ? "99+" : String(n));

interface NotificationCenterProps {
  items: NotificationItem[];
  onRead: (ids: string[]) => void;
  /** 通知を開く（既定は href へ遷移） */
  onOpen?: (item: NotificationItem) => void;
  emptyText?: string;
  className?: string;
}

export function NotificationCenter({ items, onRead, onOpen, emptyText = "通知はありません", className = "" }: NotificationCenterProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [now, setNow] = useState(() => Date.now());
  const rootRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const unread = items.filter((i) => !i.read);
  const shown = tab === "unread" ? unread : items;

  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        bellRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const openItem = (item: NotificationItem) => {
    if (!item.read) onRead([item.id]);
    setOpen(false);
    if (onOpen) onOpen(item);
    else if (item.href) window.location.assign(item.href);
  };

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        ref={bellRef}
        type="button"
        aria-label={unread.length ? `通知（未読 ${unread.length} 件）` : "通知"}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => setOpen((o) => !o)}
        className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {unread.length > 0 && <span className="absolute right-0.5 top-0.5 min-w-[1.1rem] rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-[1.1rem] text-white">{badgeText(unread.length)}</span>}
      </button>
      <span className="sr-only" aria-live="polite">
        {unread.length ? `未読の通知が ${unread.length} 件あります` : ""}
      </span>
      {open && (
        <div id={`${id}-panel`} role="dialog" aria-label="通知" className="absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2">
            <div role="tablist" aria-label="表示する通知" className="flex gap-1">
              {(["all", "unread"] as const).map((t) => (
                <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded px-2 py-1 text-xs ${tab === t ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                  {t === "all" ? "すべて" : `未読 ${unread.length}`}
                </button>
              ))}
            </div>
            <button type="button" disabled={unread.length === 0} onClick={() => onRead(unread.map((i) => i.id))} className="text-xs text-blue-600 hover:underline disabled:text-slate-300 disabled:no-underline">
              すべて既読にする
            </button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {shown.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-400">{emptyText}</li>}
            {shown.map((item) => (
              <li key={item.id}>
                <button type="button" onClick={() => openItem(item)} className={`flex w-full gap-3 px-3 py-2.5 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none ${item.read ? "" : "bg-blue-50/40"}`}>
                  {item.icon && <span className="mt-0.5 shrink-0">{item.icon}</span>}
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm ${item.read ? "text-slate-700" : "font-semibold text-slate-900"}`}>{item.title}</span>
                    {item.body && <span className="line-clamp-2 block text-xs text-slate-500">{item.body}</span>}
                    <span className="mt-0.5 block text-[11px] text-slate-400">{relativeTime(item.createdAt, now)}</span>
                  </span>
                  {!item.read && <span aria-label="未読" className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
