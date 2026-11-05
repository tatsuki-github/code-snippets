/**
 * CopyButton — クリップボードへコピーして状態を知らせるボタン
 *
 * 設計参考: shadcn/ui のコードブロック用コピーボタン
 * - navigator.clipboard が使えない環境では textarea + execCommand にフォールバック
 * - コピー後は一定時間「コピーしました」を表示し、aria-live で通知
 */

import { useEffect, useRef, useState } from "react";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  resetMs?: number;
  className?: string;
  onCopy?: () => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
}

export function CopyButton({ text, label = "コピー", copiedLabel = "コピーしました", resetMs = 1800, className = "", onCopy }: CopyButtonProps) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function handle() {
    const ok = await copyText(text);
    setState(ok ? "copied" : "failed");
    if (ok) onCopy?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), resetMs);
  }

  return (
    <button
      type="button"
      onClick={handle}
      className={["inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500", className].join(" ")}
    >
      <span aria-hidden="true">{state === "copied" ? "✓" : "⧉"}</span>
      <span aria-live="polite">{state === "copied" ? copiedLabel : state === "failed" ? "失敗しました" : label}</span>
    </button>
  );
}
