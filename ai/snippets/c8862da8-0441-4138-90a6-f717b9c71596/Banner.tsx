/**
 * Banner — ページ上部のお知らせバナー（閉じる・アクション付き）
 *
 * 設計参考: Material UI Alert(banner 用途), Vuetify v-banner
 * - tone 別配色、dismissible で ×、action でリンク／ボタンを右側に配置
 */

import { ReactNode, useState } from "react";

type Tone = "info" | "success" | "warning" | "error";

interface BannerProps {
  children: ReactNode;
  tone?: Tone;
  action?: { label: string; onClick: () => void };
  dismissible?: boolean;
  onDismiss?: () => void;
  className?: string;
}

const tones: Record<Tone, string> = {
  info: "bg-blue-50 text-blue-900 border-blue-200",
  success: "bg-emerald-50 text-emerald-900 border-emerald-200",
  warning: "bg-amber-50 text-amber-900 border-amber-200",
  error: "bg-red-50 text-red-900 border-red-200",
};

export function Banner({ children, tone = "info", action, dismissible = true, onDismiss, className = "" }: BannerProps) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;

  return (
    <div role={tone === "error" ? "alert" : "status"} className={["flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 text-sm", tones[tone], className].join(" ")}>
      <div className="min-w-0 flex-1">{children}</div>
      {action && (
        <button type="button" onClick={action.onClick} className="font-semibold underline underline-offset-2 hover:no-underline">
          {action.label}
        </button>
      )}
      {dismissible && (
        <button
          type="button"
          aria-label="閉じる"
          onClick={() => {
            setHidden(true);
            onDismiss?.();
          }}
          className="rounded p-1 opacity-60 hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          ✕
        </button>
      )}
    </div>
  );
}
