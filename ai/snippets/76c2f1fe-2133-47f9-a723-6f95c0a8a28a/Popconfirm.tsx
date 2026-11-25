/**
 * Popconfirm — ボタンのすぐ横で「本当に削除しますか？」を確かめる小さな確認ポップアップ
 *
 * 設計参考: Ant Design Popconfirm, Material UI の確認ポップオーバー例
 * - 画面全体を覆うダイアログより軽い確認。一覧の行ごとの削除・取り消しなどに使う
 * - 開いたら「キャンセル」にフォーカス（Enter の押しっぱなしで誤って実行しない）
 * - onConfirm が Promise を返すと、完了まで実行ボタンを「処理中…」にして二重実行を防ぐ。
 *   失敗したら閉じずにエラーを表示する
 * - Esc・外側クリックで閉じ、閉じたらトリガーへフォーカスを戻す（role="alertdialog"）
 */

import { ReactNode, useEffect, useId, useRef, useState } from "react";

interface PopconfirmProps {
  title: ReactNode;
  description?: ReactNode;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  placement?: "top" | "bottom";
  children: (props: { onClick: () => void; "aria-haspopup": "dialog"; "aria-expanded": boolean; ref: (el: HTMLElement | null) => void }) => ReactNode;
}

export function Popconfirm({ title, description, onConfirm, onCancel, confirmText = "実行", cancelText = "キャンセル", danger = true, placement = "top", children }: PopconfirmProps) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rootRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onDown = (e: MouseEvent) => !rootRef.current?.contains(e.target as Node) && !busy && close(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, busy]);

  function close(returnFocus = true) {
    setOpen(false);
    setError(null);
    onCancel?.();
    if (returnFocus) triggerRef.current?.focus();
  }

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      if (!mounted.current) return;
      setOpen(false);
      triggerRef.current?.focus();
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "処理に失敗しました");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <span ref={rootRef} className="relative inline-block">
      {children({
        onClick: () => (open ? close() : setOpen(true)),
        "aria-haspopup": "dialog",
        "aria-expanded": open,
        ref: (el) => {
          triggerRef.current = el;
        },
      })}
      {open && (
        <div
          role="alertdialog"
          aria-labelledby={`${id}-t`}
          aria-describedby={description || error ? `${id}-d` : undefined}
          className={["absolute left-1/2 z-50 w-72 -translate-x-1/2 rounded-lg border border-slate-200 bg-white p-3 text-left shadow-lg", placement === "top" ? "bottom-full mb-2" : "top-full mt-2"].join(" ")}
        >
          <p id={`${id}-t`} className="flex items-start gap-2 text-sm font-medium text-slate-900">
            <span aria-hidden className="text-amber-500">
              ⚠
            </span>
            {title}
          </p>
          {(description || error) && (
            <div id={`${id}-d`} className="mt-1 pl-6 text-xs">
              {description && <p className="text-slate-600">{description}</p>}
              {error && <p className="mt-1 text-red-600">{error}</p>}
            </div>
          )}
          <div className="mt-3 flex justify-end gap-2">
            <button ref={cancelRef} type="button" disabled={busy} onClick={() => close()} className="rounded border border-slate-300 px-3 py-1 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {cancelText}
            </button>
            <button
              type="button"
              disabled={busy}
              aria-busy={busy || undefined}
              onClick={confirm}
              className={["rounded px-3 py-1 text-xs font-medium text-white disabled:opacity-60", danger ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"].join(" ")}
            >
              {busy ? "処理中…" : confirmText}
            </button>
          </div>
        </div>
      )}
    </span>
  );
}
