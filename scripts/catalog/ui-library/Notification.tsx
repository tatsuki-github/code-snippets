/**
 * Notification — 通知カード（静的表示）と、画面の隅に積む通知システム（NotificationsProvider + useNotifications）
 *
 * 設計参考: Mantine Notification / Notifications, Ant Design notification / message
 * - Notification: 色・アイコン・タイトル・本文・閉じるボタン・読み込み中（スピナー）を持つカード。赤は role="alert"、他は "status"
 * - useNotifications().show / update / hide / clean。位置（右上・下中央など 6 か所）、件数上限（超えた分は待ち行列）、自動消去（ホバー中は停止）
 * - update で「保存中…（loading）」→「保存しました」のように同じ通知を書き換えられる。message() は上部中央の短いメッセージ（Ant message 相当）
 * - 状態遷移は純粋関数 notificationsReducer、表示件数の分け方は applyLimit に分けている。描画は mount 後に document.body へ portal
 */

import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

export type NotificationColor =
  "blue" | "green" | "red" | "yellow" | "gray" | "violet";

const accent: Record<NotificationColor, { bar: string; icon: string }> = {
  blue: { bar: "bg-blue-500", icon: "bg-blue-500 text-white" },
  green: { bar: "bg-emerald-500", icon: "bg-emerald-500 text-white" },
  red: { bar: "bg-red-500", icon: "bg-red-500 text-white" },
  yellow: { bar: "bg-amber-400", icon: "bg-amber-400 text-amber-950" },
  gray: { bar: "bg-slate-400", icon: "bg-slate-500 text-white" },
  violet: { bar: "bg-violet-500", icon: "bg-violet-500 text-white" },
};

function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "inline-block size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none",
        className,
      )}
    />
  );
}

/* ---------------- Notification（静的カード） ---------------- */

export interface NotificationProps {
  title?: ReactNode;
  children?: ReactNode;
  color?: NotificationColor;
  icon?: ReactNode;
  loading?: boolean;
  withCloseButton?: boolean;
  onClose?: () => void;
  withBorder?: boolean;
  closeButtonLabel?: string;
  className?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export function Notification({
  title,
  children,
  color = "blue",
  icon,
  loading = false,
  withCloseButton = true,
  onClose,
  withBorder = true,
  closeButtonLabel = "閉じる",
  className,
  onMouseEnter,
  onMouseLeave,
}: NotificationProps) {
  const a = accent[color];
  const hasIcon = loading || icon !== undefined;
  return (
    <div
      role={color === "red" ? "alert" : "status"}
      aria-busy={loading || undefined}
      data-color={color}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className={cx(
        "pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-lg bg-white p-3 pl-4 text-slate-900 shadow-lg",
        withBorder && "border border-slate-200",
        className,
      )}
    >
      {!hasIcon && (
        <span
          aria-hidden="true"
          className={cx("absolute inset-y-2 left-1.5 w-1 rounded-full", a.bar)}
        />
      )}
      {hasIcon && (
        <span
          aria-hidden="true"
          className={cx(
            "flex size-7 shrink-0 items-center justify-center rounded-full text-sm",
            loading ? "text-slate-500" : a.icon,
          )}
        >
          {loading ? <Spinner /> : icon}
        </span>
      )}
      <div className="min-w-0 flex-1 pt-0.5">
        {title && <p className="text-sm font-semibold leading-5">{title}</p>}
        {children && (
          <div className={cx("text-sm text-slate-600", title ? "mt-0.5" : "")}>
            {children}
          </div>
        )}
      </div>
      {withCloseButton && (
        <button
          type="button"
          aria-label={closeButtonLabel}
          onClick={onClose}
          className="-mr-1 flex size-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
    </div>
  );
}

/* ---------------- 通知システム ---------------- */

export type NotificationPosition =
  | "top-left"
  | "top-right"
  | "top-center"
  | "bottom-left"
  | "bottom-right"
  | "bottom-center";

export interface NotificationData {
  /** 指定すると同じ id の通知を置き換える */
  id?: string;
  title?: ReactNode;
  message?: ReactNode;
  color?: NotificationColor;
  icon?: ReactNode;
  loading?: boolean;
  /** ms。false で自動では消さない（省略時は Provider の値、loading 中は消さない） */
  autoClose?: number | false;
  withCloseButton?: boolean;
  onClose?: () => void;
}

export type MessageType = "info" | "success" | "warning" | "error" | "loading";

export interface NotificationItem extends NotificationData {
  id: string;
  kind: "notification" | "message";
  messageType?: MessageType;
}

export type NotificationsAction =
  | { type: "show"; item: NotificationItem }
  | { type: "update"; id: string; data: Partial<NotificationData> }
  | { type: "hide"; id: string }
  | { type: "clean"; kind?: NotificationItem["kind"] };

export function notificationsReducer(
  state: NotificationItem[],
  action: NotificationsAction,
): NotificationItem[] {
  switch (action.type) {
    case "show": {
      const i = state.findIndex((n) => n.id === action.item.id);
      if (i < 0) return [...state, action.item];
      const next = state.slice();
      next[i] = action.item;
      return next;
    }
    case "update":
      return state.map((n) =>
        n.id === action.id ? { ...n, ...action.data, id: n.id } : n,
      );
    case "hide":
      return state.filter((n) => n.id !== action.id);
    case "clean":
      return action.kind ? state.filter((n) => n.kind !== action.kind) : [];
  }
}

/** 上限を超えた分は待ち行列に回す（表示中が消えると順に出てくる） */
export function applyLimit<T>(items: T[], limit: number) {
  const n = Math.max(0, limit);
  return { visible: items.slice(0, n), queued: items.slice(n) };
}

/** 位置ごとの配置クラス */
export function positionClasses(position: NotificationPosition): string {
  const v = position.startsWith("top") ? "top-4" : "bottom-4";
  const h = position.endsWith("left")
    ? "left-4 items-start"
    : position.endsWith("right")
      ? "right-4 items-end"
      : "left-1/2 -translate-x-1/2 items-center";
  return `${v} ${h} ${position.startsWith("bottom") ? "flex-col-reverse" : "flex-col"}`;
}

export interface MessageOptions {
  type?: MessageType;
  /** ms。0 で自動では消さない（loading は既定で消さない） */
  duration?: number;
  id?: string;
}

export interface NotificationsApi {
  show: (data: NotificationData) => string;
  update: (id: string, data: Partial<NotificationData>) => void;
  hide: (id: string) => void;
  clean: () => void;
  /** 上部中央に出す短いメッセージ */
  message: (content: ReactNode, options?: MessageOptions) => string;
}

const NotificationsContext = createContext<NotificationsApi | null>(null);

export function useNotifications(): NotificationsApi {
  const ctx = useContext(NotificationsContext);
  if (!ctx)
    throw new Error(
      "NotificationsProvider の内部で useNotifications を使用してください",
    );
  return ctx;
}

/** 自動消去のタイマー（ホバー中は止めて、残り時間から再開する） */
function useAutoClose(
  ms: number | false,
  onTimeout: () => void,
  resetKey: unknown,
) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(ms);
  const cb = useRef(onTimeout);
  cb.current = onTimeout;

  useEffect(() => {
    remaining.current = ms;
  }, [ms, resetKey]);

  useEffect(() => {
    const left = remaining.current;
    if (paused || left === false || left <= 0) return;
    const started = Date.now();
    const t = setTimeout(() => cb.current(), left);
    return () => {
      clearTimeout(t);
      if (remaining.current !== false)
        remaining.current = left - (Date.now() - started);
    };
  }, [paused, ms, resetKey]);

  return { pause: () => setPaused(true), resume: () => setPaused(false) };
}

function NotificationEntry({
  item,
  defaultAutoClose,
  onHide,
}: {
  item: NotificationItem;
  defaultAutoClose: number | false;
  onHide: (id: string) => void;
}) {
  const close = useCallback(() => {
    item.onClose?.();
    onHide(item.id);
  }, [item, onHide]);
  const ms =
    item.autoClose !== undefined
      ? item.autoClose
      : item.loading
        ? false
        : defaultAutoClose;
  const timer = useAutoClose(
    ms,
    close,
    `${item.loading}-${String(item.title)}-${String(item.message)}`,
  );
  return (
    <Notification
      title={item.title}
      color={item.color}
      icon={item.icon}
      loading={item.loading}
      withCloseButton={item.withCloseButton ?? true}
      onClose={close}
      onMouseEnter={timer.pause}
      onMouseLeave={timer.resume}
      className="w-80 max-w-[calc(100vw-2rem)] animate-[notif-in_200ms_ease-out] motion-reduce:animate-none"
    >
      {item.message}
    </Notification>
  );
}

const messageIcon: Record<
  Exclude<MessageType, "loading">,
  { mark: string; cls: string }
> = {
  info: { mark: "i", cls: "bg-blue-500" },
  success: { mark: "✓", cls: "bg-emerald-500" },
  warning: { mark: "!", cls: "bg-amber-500" },
  error: { mark: "✕", cls: "bg-red-500" },
};

function MessageEntry({
  item,
  onHide,
}: {
  item: NotificationItem;
  onHide: (id: string) => void;
}) {
  const type = item.messageType ?? "info";
  const close = useCallback(() => onHide(item.id), [item.id, onHide]);
  const ms =
    item.autoClose !== undefined
      ? item.autoClose
      : type === "loading"
        ? false
        : 3000;
  const timer = useAutoClose(ms, close, `${type}-${String(item.message)}`);
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      onMouseEnter={timer.pause}
      onMouseLeave={timer.resume}
      className="pointer-events-auto flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm text-slate-800 shadow-lg animate-[notif-in_200ms_ease-out] motion-reduce:animate-none"
    >
      {type === "loading" ? (
        <Spinner className="text-blue-500" />
      ) : (
        <span
          aria-hidden="true"
          className={cx(
            "flex size-4 items-center justify-center rounded-full text-[10px] font-bold text-white",
            messageIcon[type].cls,
          )}
        >
          {messageIcon[type].mark}
        </span>
      )}
      <span>{item.message}</span>
    </div>
  );
}

export interface NotificationsProviderProps {
  children: ReactNode;
  position?: NotificationPosition;
  /** 同時に表示する通知の数 */
  limit?: number;
  /** 既定の自動消去（ms）。false で消さない */
  autoClose?: number | false;
  zIndex?: number;
}

export function NotificationsProvider({
  children,
  position = "top-right",
  limit = 5,
  autoClose = 4000,
  zIndex = 400,
}: NotificationsProviderProps) {
  const [items, dispatch] = useReducer(
    notificationsReducer,
    [] as NotificationItem[],
  );
  const [mounted, setMounted] = useState(false);
  const seq = useRef(0);
  useEffect(() => setMounted(true), []);

  const hide = useCallback((id: string) => dispatch({ type: "hide", id }), []);
  const api = useMemo<NotificationsApi>(
    () => ({
      show(data: NotificationData) {
        const id = data.id ?? `n${++seq.current}`;
        dispatch({ type: "show", item: { ...data, id, kind: "notification" } });
        return id;
      },
      update(id: string, data: Partial<NotificationData>) {
        dispatch({ type: "update", id, data });
      },
      hide,
      clean() {
        dispatch({ type: "clean" });
      },
      message(content: ReactNode, options: MessageOptions = {}) {
        const id = options.id ?? `m${++seq.current}`;
        dispatch({
          type: "show",
          item: {
            id,
            kind: "message",
            message: content,
            messageType: options.type ?? "info",
            autoClose:
              options.duration === undefined
                ? undefined
                : options.duration > 0
                  ? options.duration
                  : false,
          },
        });
        return id;
      },
    }),
    [hide],
  );

  const notes = applyLimit(
    items.filter((n) => n.kind === "notification"),
    limit,
  ).visible;
  const messages = items.filter((n) => n.kind === "message");

  return (
    <NotificationsContext.Provider value={api}>
      {children}
      {mounted &&
        createPortal(
          <>
            <style>{`@keyframes notif-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}`}</style>
            <section
              aria-label="通知"
              className={cx(
                "pointer-events-none fixed flex gap-2",
                positionClasses(position),
              )}
              style={{ zIndex }}
            >
              {notes.map((n) => (
                <NotificationEntry
                  key={n.id}
                  item={n}
                  defaultAutoClose={autoClose}
                  onHide={hide}
                />
              ))}
            </section>
            <section
              aria-label="メッセージ"
              className="pointer-events-none fixed left-1/2 top-4 flex -translate-x-1/2 flex-col items-center gap-2"
              style={{ zIndex: zIndex + 1 }}
            >
              {messages.map((m) => (
                <MessageEntry key={m.id} item={m} onHide={hide} />
              ))}
            </section>
          </>,
          document.body,
        )}
    </NotificationsContext.Provider>
  );
}
