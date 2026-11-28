/**
 * Prose — Markdown などから作った HTML（見出し・段落・リスト・引用・コード・表・画像）に読みやすい文字組みを付ける入れ物
 *
 * 設計参考: Chakra UI Prose, Tailwind CSS Typography（prose クラス）
 * - 子孫セレクタのスタイルを <style> で出し、useId から作ったクラスで範囲を限定する（外のページに漏れない）
 * - 文字サイズ（sm / base / lg）と行の最大幅、本文・見出し・リンク・枠線の色を CSS 変数で上書きできる
 * - 日本語の本文向けに行間を広め（1.8）にし、長い URL やコードは折り返す。表は横にはみ出したらスクロール
 * - html を渡すときはサニタイズ済み（信頼できる）HTML に限る。CSS の生成は純粋関数 proseCss
 */

import { CSSProperties, ReactNode, useId } from "react";

export type ProseSize = "sm" | "base" | "lg";

const SIZES: Record<ProseSize, { font: string; line: number }> = {
  sm: { font: "0.875rem", line: 1.75 },
  base: { font: "1rem", line: 1.8 },
  lg: { font: "1.125rem", line: 1.85 },
};

/** useId の値をクラス名に使える形にする */
export function scopeClass(id: string): string {
  return `prose-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** スコープ付きの文字組み CSS */
export function proseCss(scope: string, size: ProseSize = "base"): string {
  const s = `.${scope}`;
  const { font, line } = SIZES[size];
  const rules: [string, string][] = [
    [
      "",
      `font-size:${font};line-height:${line};color:var(--prose-body,#334155);overflow-wrap:anywhere`,
    ],
    [" > :first-child", "margin-top:0"],
    [" > :last-child", "margin-bottom:0"],
    [
      " :where(h1,h2,h3,h4)",
      "color:var(--prose-heading,#0f172a);font-weight:700;line-height:1.35;scroll-margin-top:4rem",
    ],
    [" h1", "font-size:2em;margin:0 0 .8em"],
    [
      " h2",
      "font-size:1.5em;margin:1.8em 0 .8em;padding-bottom:.3em;border-bottom:1px solid var(--prose-border,#e2e8f0)",
    ],
    [" h3", "font-size:1.25em;margin:1.6em 0 .6em"],
    [" h4", "font-size:1em;margin:1.4em 0 .5em"],
    [" p", "margin:1em 0"],
    [
      " a",
      "color:var(--prose-link,#1d4ed8);text-decoration:underline;text-underline-offset:2px",
    ],
    [" a:hover", "text-decoration-thickness:2px"],
    [" strong", "color:var(--prose-heading,#0f172a);font-weight:600"],
    [" :where(ul,ol)", "margin:1em 0;padding-left:1.6em"],
    [" ul", "list-style:disc"],
    [" ol", "list-style:decimal"],
    [" li", "margin:.35em 0"],
    [" li::marker", "color:var(--prose-marker,#94a3b8)"],
    [" :where(ul,ol) :where(ul,ol)", "margin:.35em 0"],
    [
      " blockquote",
      "margin:1.4em 0;padding:.2em 0 .2em 1em;border-left:4px solid var(--prose-border,#e2e8f0);color:var(--prose-quote,#475569)",
    ],
    [
      " hr",
      "margin:2.4em 0;border:0;border-top:1px solid var(--prose-border,#e2e8f0)",
    ],
    [
      " :not(pre) > code",
      "font-size:.875em;padding:.15em .4em;border-radius:.3em;background:var(--prose-code-bg,#f1f5f9);color:var(--prose-heading,#0f172a)",
    ],
    [
      " pre",
      "margin:1.4em 0;padding:1em 1.2em;border-radius:.5em;background:var(--prose-pre-bg,#0f172a);color:var(--prose-pre,#e2e8f0);overflow-x:auto;font-size:.875em;line-height:1.7",
    ],
    [" pre code", "background:none;padding:0;color:inherit;font-size:inherit"],
    [
      " :where(code,pre)",
      "font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace",
    ],
    [
      " table",
      "display:block;max-width:100%;overflow-x:auto;margin:1.6em 0;border-collapse:collapse;font-size:.9em",
    ],
    [
      " :where(th,td)",
      "padding:.5em .8em;border:1px solid var(--prose-border,#e2e8f0);text-align:left;vertical-align:top",
    ],
    [
      " thead th",
      "background:var(--prose-code-bg,#f1f5f9);color:var(--prose-heading,#0f172a);font-weight:600",
    ],
    [" img", "max-width:100%;height:auto;margin:1.6em 0;border-radius:.5em"],
  ];
  return rules.map(([sel, body]) => `${s}${sel}{${body}}`).join("");
}

export interface ProseProps {
  children?: ReactNode;
  /** サニタイズ済みの HTML 文字列（children の代わり） */
  html?: string;
  size?: ProseSize;
  /** 行の最大幅（既定 65ch。none で制限なし） */
  maxWidth?: string;
  as?: "div" | "article" | "section";
  className?: string;
  style?: CSSProperties;
}

export function Prose({
  children,
  html,
  size = "base",
  maxWidth = "65ch",
  as: Tag = "div",
  className = "",
  style,
}: ProseProps) {
  const scope = scopeClass(useId());
  const box: CSSProperties = {
    maxWidth: maxWidth === "none" ? undefined : maxWidth,
    ...style,
  };
  return (
    <>
      <style>{proseCss(scope, size)}</style>
      {html !== undefined ? (
        <Tag
          className={[scope, className].join(" ")}
          style={box}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <Tag className={[scope, className].join(" ")} style={box}>
          {children}
        </Tag>
      )}
    </>
  );
}
