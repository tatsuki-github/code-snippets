/**
 * Result — 処理の結果やエラーページを「アイコン + 見出し + 説明 + 次の操作」で示す結果画面
 *
 * 設計参考: Ant Design Result, Material UI の 404 / 完了画面の例
 * - status: success / error / warning / info と、HTTP の 403 / 404 / 500 の定番文言を持つ
 * - 見出しは h1〜h3 を選べる（ページ全体なら h1、カードの中なら h2 以下）
 * - extra に「一覧へ戻る」などのボタン、children に詳細（エラー内容・受付番号）を置ける
 * - 送信完了など画面遷移で現れる場合に気付けるよう、マウント時に見出しへフォーカスできる（autoFocus）
 */

import { ReactNode, useEffect, useRef } from "react";

export type ResultStatus = "success" | "error" | "warning" | "info" | "403" | "404" | "500";

const PRESET: Record<ResultStatus, { icon: string; tone: string; title: string; subTitle?: string }> = {
  success: { icon: "✓", tone: "bg-emerald-100 text-emerald-700", title: "完了しました" },
  error: { icon: "✕", tone: "bg-red-100 text-red-700", title: "処理に失敗しました" },
  warning: { icon: "!", tone: "bg-amber-100 text-amber-700", title: "確認が必要です" },
  info: { icon: "i", tone: "bg-blue-100 text-blue-700", title: "お知らせ" },
  "403": { icon: "403", tone: "bg-slate-100 text-slate-700", title: "アクセスできません", subTitle: "このページを表示する権限がありません。管理者にお問い合わせください。" },
  "404": { icon: "404", tone: "bg-slate-100 text-slate-700", title: "ページが見つかりません", subTitle: "URL が間違っているか、ページが移動・削除された可能性があります。" },
  "500": { icon: "500", tone: "bg-slate-100 text-slate-700", title: "サーバーでエラーが発生しました", subTitle: "時間をおいて再度お試しください。解決しない場合はお問い合わせください。" },
};

interface ResultProps {
  status: ResultStatus;
  title?: ReactNode;
  subTitle?: ReactNode;
  extra?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  headingLevel?: 1 | 2 | 3;
  autoFocus?: boolean;
  className?: string;
}

export function Result({ status, title, subTitle, extra, children, icon, headingLevel = 2, autoFocus = false, className = "" }: ResultProps) {
  const preset = PRESET[status];
  const headingRef = useRef<HTMLHeadingElement>(null);
  const H = `h${headingLevel}` as "h1" | "h2" | "h3";
  const code = /^\d+$/.test(status);

  useEffect(() => {
    if (autoFocus) headingRef.current?.focus();
  }, [autoFocus]);

  return (
    <section className={["mx-auto flex max-w-lg flex-col items-center px-4 py-10 text-center", className].join(" ")}>
      <div aria-hidden className={["flex items-center justify-center rounded-full font-bold", code ? "h-20 w-20 text-2xl" : "h-16 w-16 text-3xl", preset.tone].join(" ")}>
        {icon ?? preset.icon}
      </div>
      <H ref={headingRef} tabIndex={autoFocus ? -1 : undefined} className="mt-5 text-xl font-semibold text-slate-900 outline-none">
        {title ?? preset.title}
      </H>
      {(subTitle ?? preset.subTitle) && <p className="mt-2 text-sm text-slate-600">{subTitle ?? preset.subTitle}</p>}
      {extra && <div className="mt-6 flex flex-wrap justify-center gap-2">{extra}</div>}
      {children && <div className="mt-6 w-full rounded-lg bg-slate-50 p-4 text-left text-sm text-slate-700">{children}</div>}
    </section>
  );
}
