/**
 * ConfirmDialog — Promise で結果を受け取る確認ダイアログ（useConfirm）
 *
 * 設計参考: shadcn/ui AlertDialog, Material UI Dialog(confirm 用途)
 * - const confirm = useConfirm(); if (await confirm({ title, danger: true })) { ... }
 * - role="alertdialog"、既定フォーカスはキャンセル側（破壊的操作の誤爆防止）、Esc でキャンセル
 */

import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

type Confirm = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

export function useConfirm(): Confirm {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error("ConfirmProvider の内部で useConfirm を使用してください");
  return ctx;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ options: ConfirmOptions; resolve: (v: boolean) => void } | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback<Confirm>(
    (options) =>
      new Promise<boolean>((resolve) => {
        // すでに表示中なら、先の確認はキャンセル扱いで解決する（Promise を宙に浮かせない）
        setState((prev) => {
          prev?.resolve(false);
          return { options, resolve };
        });
      }),
    []
  );

  const close = useCallback(
    (result: boolean) => {
      state?.resolve(result);
      setState(null);
    },
    [state]
  );

  useEffect(() => {
    if (!state) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [state, close]);

  const o = state?.options;
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {o &&
        createPortal(
          <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
            <div className="absolute inset-0 bg-black/40" onClick={() => close(false)} aria-hidden="true" />
            <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" className="relative w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
              <h2 id="confirm-title" className="text-base font-semibold text-slate-900">
                {o.title}
              </h2>
              {o.description && <div className="mt-2 text-sm text-slate-600">{o.description}</div>}
              <div className="mt-6 flex justify-end gap-2">
                <button ref={cancelRef} type="button" onClick={() => close(false)} className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                  {o.cancelLabel ?? "キャンセル"}
                </button>
                <button
                  type="button"
                  onClick={() => close(true)}
                  className={["rounded-md px-4 py-2 text-sm font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2", o.danger ? "bg-red-600 hover:bg-red-700 focus-visible:ring-red-500" : "bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500"].join(" ")}
                >
                  {o.confirmLabel ?? "OK"}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </ConfirmContext.Provider>
  );
}
