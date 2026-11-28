/**
 * DownloadTrigger — 文字列・Blob・（非同期の）関数から作ったデータを、押すとファイルとして保存させるボタン
 *
 * 設計参考: Chakra UI Download Trigger
 * - data は文字列・Blob・それを返す関数（Promise 可）。関数は押したときに初めて呼ぶ（重い CSV 生成などを後回しにできる）
 * - 生成中は aria-busy と「準備中…」表示で二重押しを防ぐ。失敗したら onError に渡す
 * - Blob URL を作って <a download> をクリックし、少し後に URL を解放する（メモリを残さない）
 * - ファイル名に使えない文字（/ \ : * ? " < > |）は _ に置き換える。CSV は bom で Excel 向けに BOM を付けられる
 */

import {
  ButtonHTMLAttributes,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";

export type DownloadData = string | Blob;
export type DownloadSource =
  DownloadData | (() => DownloadData | Promise<DownloadData>);

/** ファイル名に使えない文字を置き換える */
export function sanitizeFileName(name: string, fallback = "download"): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 200);
  return cleaned || fallback;
}

/** 文字列なら Blob にする（bom=true で先頭に UTF-8 BOM） */
export function toBlob(
  data: DownloadData,
  mimeType = "text/plain;charset=utf-8",
  bom = false,
): Blob {
  if (typeof data !== "string") return data;
  return new Blob(bom ? ["﻿", data] : [data], { type: mimeType });
}

/** Blob を保存させる（ブラウザ以外・URL.createObjectURL が無い環境では false） */
export function downloadBlob(blob: Blob, fileName: string): boolean {
  if (
    typeof document === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  )
    return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = sanitizeFileName(fileName);
  a.rel = "noopener";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL?.(url), 1000);
  return true;
}

export interface DownloadTriggerProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onError"
> {
  data: DownloadSource;
  fileName: string;
  mimeType?: string;
  bom?: boolean;
  onDownloaded?: (fileName: string) => void;
  onError?: (error: unknown) => void;
  pendingLabel?: ReactNode;
  children?: ReactNode;
}

export function DownloadTrigger({
  data,
  fileName,
  mimeType,
  bom = false,
  onDownloaded,
  onError,
  pendingLabel = "準備中…",
  children = "ダウンロード",
  className = "",
  disabled,
  onClick,
  type = "button",
  ...rest
}: DownloadTriggerProps) {
  const [pending, setPending] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = async () => {
    setPending(true);
    try {
      const value = typeof data === "function" ? await data() : data;
      if (!alive.current) return;
      downloadBlob(toBlob(value, mimeType, bom), fileName);
      onDownloaded?.(sanitizeFileName(fileName));
    } catch (e) {
      onError?.(e);
    } finally {
      if (alive.current) setPending(false);
    }
  };

  return (
    <button
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) void run();
      }}
      className={`inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...rest}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
      </svg>
      {pending ? pendingLabel : children}
    </button>
  );
}
