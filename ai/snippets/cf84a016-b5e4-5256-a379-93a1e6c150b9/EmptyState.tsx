/**
 * EmptyState — コンテンツがない状態のプレースホルダー
 *
 * 設計原則（Refactoring UI §3-4 空の状態）:
 * - コンテンツがない画面はユーザーの第一印象
 * - イラスト / アイコン + 説明 + CTA の3要素が必須
 * - プレースホルダーデータで設計しない — 空の状態を最初にデザインする
 */

import { ReactNode } from "react";

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

// ビルトインアイコン（よく使うパターン）
const defaultIcons = {
  inbox: (
    <svg className="h-12 w-12" fill="none" viewBox="0 0 48 48" stroke="currentColor" strokeWidth={1}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M34 8H14a2 2 0 00-2 2v28a2 2 0 002 2h20a2 2 0 002-2V10a2 2 0 00-2-2z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 30h8a4 4 0 008 0h8" />
    </svg>
  ),
  search: (
    <svg className="h-12 w-12" fill="none" viewBox="0 0 48 48" stroke="currentColor" strokeWidth={1}>
      <circle cx="20" cy="20" r="12" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M28.5 28.5L40 40" />
    </svg>
  ),
  file: (
    <svg className="h-12 w-12" fill="none" viewBox="0 0 48 48" stroke="currentColor" strokeWidth={1}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M28 4H12a2 2 0 00-2 2v36a2 2 0 002 2h24a2 2 0 002-2V16L28 4z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M28 4v12h12" />
    </svg>
  ),
  users: (
    <svg className="h-12 w-12" fill="none" viewBox="0 0 48 48" stroke="currentColor" strokeWidth={1}>
      <circle cx="18" cy="16" r="6" />
      <path strokeLinecap="round" d="M4 40c0-7.7 6.3-14 14-14s14 6.3 14 14" />
      <path strokeLinecap="round" d="M32 22c3.3 0 6 2.7 6 6M38 22a6 6 0 016 6v4" />
    </svg>
  ),
} as const;

type BuiltinIcon = keyof typeof defaultIcons;

interface EmptyStateWithBuiltin extends Omit<EmptyStateProps, "icon"> {
  builtinIcon?: BuiltinIcon;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = "",
}: EmptyStateProps) {
  return (
    <div
      className={[
        "flex flex-col items-center justify-center py-16 px-8 text-center",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-live="polite"
    >
      {icon && (
        <div className="mb-4 text-slate-300">{icon}</div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-2 max-w-sm text-sm text-slate-500 leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

EmptyState.withIcon = function EmptyStateWithIcon({
  builtinIcon = "inbox",
  ...props
}: EmptyStateWithBuiltin) {
  return <EmptyState icon={defaultIcons[builtinIcon]} {...props} />;
};

// 使用例:
// <EmptyState
//   icon={<InboxIcon className="h-12 w-12" />}
//   title="メッセージがありません"
//   description="受信したメッセージがここに表示されます"
//   action={<Button variant="primary">メッセージを作成</Button>}
// />
//
// // ビルトインアイコン版
// <EmptyState.withIcon
//   builtinIcon="search"
//   title="検索結果がありません"
//   description="別のキーワードで試してみてください"
// />
