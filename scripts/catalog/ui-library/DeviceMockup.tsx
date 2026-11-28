/**
 * DeviceMockup — ブラウザ・スマホ・ウィンドウ・ターミナルの枠に中身を入れて見せるモックアップ
 *
 * 設計参考: daisyUI Mockup Browser・Mockup Code・Mockup Phone・Mockup Window, Magic UI Safari・iPhone・Android
 * - BrowserMockup: 信号の 3 点と URL 欄（Safari 風）。表示用の URL は displayUrl で「https://」を省いて短くする
 * - PhoneMockup: iPhone 風（ダイナミックアイランド）と Android 風（パンチホール）。縦横比は端末に近い 9:19.5
 * - WindowMockup: タイトル付きのデスクトップウィンドウ。CodeMockup: 行頭に $ や > を付けるコード枠
 * - 枠・装飾は aria-hidden。figure + aria-label で「何の画面か」を伝え、行頭記号は選択・コピー対象から外す
 */

import { ReactNode } from "react";

/** 表示用の URL（スキームと末尾の / を省く） */
export const displayUrl = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/\/$/, "");

const Dots = () => (
  <div aria-hidden="true" className="flex gap-1.5">
    <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
    <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
    <span className="h-3 w-3 rounded-full bg-[#28c840]" />
  </div>
);

interface BrowserMockupProps {
  url: string;
  children: ReactNode;
  "aria-label"?: string;
  className?: string;
}

export function BrowserMockup({
  url,
  children,
  "aria-label": ariaLabel,
  className = "",
}: BrowserMockupProps) {
  return (
    <figure
      aria-label={ariaLabel ?? `${displayUrl(url)} の画面`}
      className={[
        "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl",
        className,
      ].join(" ")}
    >
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-slate-200 bg-slate-100 px-4 py-2.5">
        <Dots />
        <div className="mx-auto flex w-full max-w-sm items-center justify-center gap-1.5 rounded-md bg-white px-3 py-1 text-xs text-slate-500">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="h-3 w-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <span className="truncate">{displayUrl(url)}</span>
        </div>
        <span aria-hidden="true" className="w-12" />
      </div>
      <div className="relative">{children}</div>
    </figure>
  );
}

interface PhoneMockupProps {
  children: ReactNode;
  variant?: "iphone" | "android";
  width?: number;
  "aria-label"?: string;
  className?: string;
}

export function PhoneMockup({
  children,
  variant = "iphone",
  width = 260,
  "aria-label": ariaLabel = "スマートフォンの画面",
  className = "",
}: PhoneMockupProps) {
  const iphone = variant === "iphone";
  return (
    <figure
      aria-label={ariaLabel}
      className={[
        "relative mx-auto bg-slate-900 p-3 shadow-2xl",
        iphone ? "rounded-[3rem]" : "rounded-[2rem]",
        className,
      ].join(" ")}
      style={{ width, aspectRatio: "9 / 19.5" }}
    >
      {/* 側面ボタン（装飾） */}
      <span
        aria-hidden="true"
        className="absolute -left-1 top-24 h-12 w-1 rounded-l bg-slate-700"
      />
      <span
        aria-hidden="true"
        className="absolute -right-1 top-32 h-16 w-1 rounded-r bg-slate-700"
      />
      <div
        className={[
          "relative h-full w-full overflow-hidden bg-white",
          iphone ? "rounded-[2.4rem]" : "rounded-[1.5rem]",
        ].join(" ")}
      >
        {iphone ? (
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-2.5 z-10 h-6 w-24 -translate-x-1/2 rounded-full bg-black"
          />
        ) : (
          <span
            aria-hidden="true"
            className="absolute left-1/2 top-3 z-10 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-black"
          />
        )}
        <div className="h-full w-full overflow-auto">{children}</div>
        {iphone && (
          <span
            aria-hidden="true"
            className="absolute bottom-2 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-slate-900/70"
          />
        )}
      </div>
    </figure>
  );
}

interface WindowMockupProps {
  title?: string;
  children: ReactNode;
  dark?: boolean;
  className?: string;
}

export function WindowMockup({
  title,
  children,
  dark = false,
  className = "",
}: WindowMockupProps) {
  return (
    <figure
      aria-label={title ? `${title} のウィンドウ` : "ウィンドウ"}
      className={[
        "overflow-hidden rounded-xl border shadow-xl",
        dark
          ? "border-slate-700 bg-slate-900 text-slate-100"
          : "border-slate-200 bg-white",
        className,
      ].join(" ")}
    >
      <div
        className={[
          "relative flex items-center px-4 py-2.5",
          dark ? "bg-slate-800" : "bg-slate-100",
        ].join(" ")}
      >
        <Dots />
        {title && (
          <span
            className={[
              "absolute inset-x-0 text-center text-xs font-medium",
              dark ? "text-slate-300" : "text-slate-500",
            ].join(" ")}
          >
            {title}
          </span>
        )}
      </div>
      <div>{children}</div>
    </figure>
  );
}

export interface CodeLine {
  code: string;
  prefix?: string;
  tone?: "default" | "success" | "warning" | "error" | "muted";
}

/** 文字列と CodeLine の混在を CodeLine に揃え、行頭記号を既定値で埋める */
export function normalizeCodeLines(
  lines: (string | CodeLine)[],
  defaultPrefix = "$",
): Required<CodeLine>[] {
  return lines.map((l) =>
    typeof l === "string"
      ? { code: l, prefix: defaultPrefix, tone: "default" }
      : {
          code: l.code,
          prefix: l.prefix ?? defaultPrefix,
          tone: l.tone ?? "default",
        },
  );
}

const TONE = {
  default: "",
  success: "text-emerald-400",
  warning: "text-amber-300",
  error: "text-red-400",
  muted: "text-slate-500",
} as const;

interface CodeMockupProps {
  lines: (string | CodeLine)[];
  prefix?: string;
  "aria-label"?: string;
  className?: string;
}

export function CodeMockup({
  lines,
  prefix = "$",
  "aria-label": ariaLabel = "コマンド例",
  className = "",
}: CodeMockupProps) {
  const rows = normalizeCodeLines(lines, prefix);
  return (
    <figure
      aria-label={ariaLabel}
      className={[
        "overflow-x-auto rounded-xl bg-slate-900 py-4 text-sm text-slate-100 shadow-xl",
        className,
      ].join(" ")}
    >
      <div className="px-5">
        <Dots />
      </div>
      <pre className="mt-3 font-mono">
        {rows.map((r, i) => (
          <code key={i} className={["flex gap-4 px-5", TONE[r.tone]].join(" ")}>
            <span
              aria-hidden="true"
              className="w-4 shrink-0 select-none text-right opacity-50"
            >
              {r.prefix}
            </span>
            <span>{r.code}</span>
          </code>
        ))}
      </pre>
    </figure>
  );
}
