/**
 * Alert — インフォメーション / 成功 / 警告 / エラーの4種
 *
 * 設計原則（Refactoring UI）:
 * - セマンティックカラー（Green/Yellow/Red/Blue）を使用
 * - 左アクセントボーダーで視覚的強調
 * - アイコン + テキストで色以外にも情報を伝える（アクセシビリティ）
 */

import { ReactNode } from "react";

type AlertVariant = "info" | "success" | "warning" | "error";

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  onClose?: () => void;
  className?: string;
}

const alertConfig: Record<
  AlertVariant,
  { bg: string; border: string; icon: string; titleColor: string; textColor: string; role: string }
> = {
  info: {
    bg: "bg-blue-50",
    border: "border-l-4 border-blue-500",
    icon: "ℹ",
    titleColor: "text-blue-800",
    textColor: "text-blue-700",
    role: "status",
  },
  success: {
    bg: "bg-green-50",
    border: "border-l-4 border-green-500",
    icon: "✓",
    titleColor: "text-green-800",
    textColor: "text-green-700",
    role: "status",
  },
  warning: {
    bg: "bg-yellow-50",
    border: "border-l-4 border-yellow-500",
    icon: "⚠",
    titleColor: "text-yellow-800",
    textColor: "text-yellow-700",
    role: "alert",
  },
  error: {
    bg: "bg-red-50",
    border: "border-l-4 border-red-500",
    icon: "✕",
    titleColor: "text-red-800",
    textColor: "text-red-700",
    role: "alert",
  },
};

export function Alert({
  variant = "info",
  title,
  children,
  onClose,
  className = "",
}: AlertProps) {
  const config = alertConfig[variant];

  return (
    <div
      role={config.role}
      className={[
        "flex gap-3 rounded-r-md p-4",
        config.bg,
        config.border,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span
        className={`flex-shrink-0 font-bold text-base leading-5 ${config.titleColor}`}
        aria-hidden="true"
      >
        {config.icon}
      </span>

      <div className="flex-1 min-w-0">
        {title && (
          <p className={`font-semibold text-sm ${config.titleColor}`}>
            {title}
          </p>
        )}
        <div className={`text-sm mt-0.5 ${config.textColor}`}>{children}</div>
      </div>

      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="閉じる"
          className={`flex-shrink-0 rounded p-0.5 opacity-60 hover:opacity-100 transition-opacity ${config.titleColor}`}
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        </button>
      )}
    </div>
  );
}

// 使用例:
// <Alert variant="success" title="保存しました">変更内容が正常に保存されました。</Alert>
// <Alert variant="error" title="エラー" onClose={() => setError(null)}>
//   入力内容を確認してください。
// </Alert>
