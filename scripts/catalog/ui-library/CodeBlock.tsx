/**
 * CodeBlock — ファイル名・行番号・行の強調・コピー・折りたたみを持つコード表示（API ドキュメント・設定例）
 *
 * 設計参考: Mantine CodeHighlight, Chakra UI CodeBlock, shadcn/ui のコードブロック例
 * - 構文の色付けはしない（ライブラリ不要）。必要なら children 側で Prism・Shiki の結果を渡す
 * - highlightLines（"1,3-5" または数値配列）で行を強調。行番号は選択・コピーに含めない
 * - コピーボタンは「コピーしました」を読み上げ、失敗時は「選択してコピー」を案内
 * - maxLines を超える長いコードは折りたたみ、「すべて表示」で展開する
 * - 横に長い行は折り返さず横スクロール（wrap で折り返しに切り替え）
 */

import { useState } from "react";

interface CodeBlockProps {
  code: string;
  language?: string;
  filename?: string;
  showLineNumbers?: boolean;
  highlightLines?: string | number[];
  maxLines?: number;
  wrap?: boolean;
  className?: string;
}

/** "1,3-5" → Set{1,3,4,5} */
export function parseLineRanges(spec: string | number[] | undefined): Set<number> {
  if (!spec) return new Set();
  if (Array.isArray(spec)) return new Set(spec);
  const out = new Set<number>();
  for (const part of spec.split(",")) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!m) continue;
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b) && i - Math.min(a, b) < 10000; i++) out.add(i);
  }
  return out;
}

export function CodeBlock({ code, language, filename, showLineNumbers = true, highlightLines, maxLines = 30, wrap = false, className = "" }: CodeBlockProps) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const [expanded, setExpanded] = useState(false);
  const lines = code.replace(/\n$/, "").split("\n");
  const marked = parseLineRanges(highlightLines);
  const collapsible = lines.length > maxLines;
  const visible = collapsible && !expanded ? lines.slice(0, maxLines) : lines;
  const digits = String(lines.length).length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied("idle"), 2000);
  }

  return (
    <figure className={["overflow-hidden rounded-lg border border-slate-800 bg-slate-950 text-sm text-slate-100", className].join(" ")}>
      <figcaption className="flex items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-400">
        <span className="truncate font-mono">{filename ?? language ?? ""}</span>
        <span className="flex items-center gap-2">
          {filename && language && <span className="rounded bg-slate-800 px-1.5 py-0.5">{language}</span>}
          <button type="button" onClick={copy} className="rounded px-2 py-0.5 text-slate-300 hover:bg-slate-800">
            {copied === "done" ? "コピーしました" : copied === "failed" ? "選択してコピーしてください" : "コピー"}
          </button>
          <span aria-live="polite" className="sr-only">
            {copied === "done" ? "コードをコピーしました" : ""}
          </span>
        </span>
      </figcaption>
      <div className="relative">
        <pre className={["py-3 font-mono leading-6", wrap ? "whitespace-pre-wrap break-all" : "overflow-x-auto"].join(" ")} tabIndex={0} aria-label={filename ? `${filename} のコード` : "コード"}>
          <code className={language ? `language-${language}` : undefined}>
            {visible.map((line, i) => {
              const n = i + 1;
              return (
                <span key={i} className={["block pr-4", marked.has(n) ? "border-l-2 border-amber-400 bg-amber-400/10" : "border-l-2 border-transparent"].join(" ")}>
                  {showLineNumbers && (
                    <span aria-hidden className="inline-block select-none pl-3 pr-4 text-right text-slate-500" style={{ width: `${digits + 2.5}ch` }} data-line-number={n} />
                  )}
                  <span className={showLineNumbers ? "" : "pl-4"}>{line || " "}</span>
                  {"\n"}
                </span>
              );
            })}
          </code>
        </pre>
        {collapsible && !expanded && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-slate-950" />}
      </div>
      {collapsible && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)} className="w-full border-t border-slate-800 bg-slate-900 py-1.5 text-xs text-slate-300 hover:bg-slate-800">
          {expanded ? "折りたたむ" : `すべて表示（${lines.length} 行）`}
        </button>
      )}
      {/* 行番号は CSS で描く（テキストに含めないので、選択・コピーしても番号が混ざらない） */}
      <style>{"[data-line-number]::before{content:attr(data-line-number)}"}</style>
    </figure>
  );
}
