/**
 * Toast — ToastProvider + useToast（Snackbar 相当の一時通知）
 *
 * 設計参考: Material UI Snackbar, shadcn/ui Sonner, Vuetify v-snackbar
 * - useToast().show({ title, description, tone, duration, action })
 * - 画面右下にスタック、duration 経過で自動消去（ホバー中は停止）
 * - aria-live で読み上げ（error は assertive）
 */

import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Tone = "info" | "success" | "warning" | "error";

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: Tone;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

interface ToastItem extends ToastOptions {
  id: number;
}

interface ToastContextValue {
  show: (options: ToastOptions) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("ToastProvider の内部で useToast を使用してください");
  return ctx;
}

const toneClasses: Record<Tone, string> = {
  info: "border-blue-200 bg-white text-slate-900 [&_.bar]:bg-blue-500",
  success: "border-emerald-200 bg-white text-slate-900 [&_.bar]:bg-emerald-500",
  warning: "border-amber-200 bg-white text-slate-900 [&_.bar]:bg-amber-500",
  error: "border-red-200 bg-white text-slate-900 [&_.bar]:bg-red-500",
};

function ToastView({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(item.duration ?? 4000);
  const startedAt = useRef(0);

  useEffect(() => {
    if (paused || remaining.current === Infinity) return;
    startedAt.current = Date.now();
    const t = setTimeout(onDismiss, remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current -= Date.now() - startedAt.current;
    };
  }, [paused, onDismiss]);

  const tone = item.tone ?? "info";
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={["pointer-events-auto flex w-80 max-w-full overflow-hidden rounded-lg border shadow-lg", toneClasses[tone]].join(" ")}
    >
      <div className="bar w-1.5 shrink-0" />
      <div className="min-w-0 flex-1 p-3">
        <p className="text-sm font-semibold">{item.title}</p>
        {item.description && <p className="mt-0.5 text-sm text-slate-600">{item.description}</p>}
        {item.action && (
          <button
            type="button"
            onClick={() => {
              item.action?.onClick();
              onDismiss();
            }}
            className="mt-2 text-sm font-medium text-blue-600 hover:underline"
          >
            {item.action.label}
          </button>
        )}
      </div>
      <button type="button" aria-label="閉じる" onClick={onDismiss} className="self-start p-2 text-slate-400 hover:text-slate-600">
        ×
      </button>
    </div>
  );
}

export function ToastProvider({ children, max = 4 }: { children: ReactNode; max?: number }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setItems((list) => list.filter((t) => t.id !== id)), []);
  const show = useCallback(
    (options: ToastOptions) => {
      const id = nextId.current++;
      setItems((list) => [...list, { ...options, id }].slice(-max));
      return id;
    },
    [max]
  );
  const value = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== "undefined" &&
        createPortal(
          <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
            {items.map((item) => (
              <ToastView key={item.id} item={item} onDismiss={() => dismiss(item.id)} />
            ))}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}
