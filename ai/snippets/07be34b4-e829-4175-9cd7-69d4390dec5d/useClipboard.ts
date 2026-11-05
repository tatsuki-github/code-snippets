/**
 * useClipboard — クリップボードへのコピーを管理する Hook
 *
 * 用途:
 * - 「コードをコピー」ボタン
 * - 招待リンク・API キーのコピー
 * - テキストコンテンツのワンクリックコピー
 *
 * 設計:
 * - Clipboard API（非同期）を使用。HTTPS または localhost 必須
 * - isCopied は timeout ミリ秒後に自動で false に戻る（UI フィードバック用）
 * - エラー時は console.warn して isCopied を false のままにする
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface UseClipboardOptions {
  /** コピー成功後に isCopied が true を維持するミリ秒（デフォルト: 2000） */
  timeout?: number;
}

export interface UseClipboardReturn {
  /** テキストをクリップボードにコピーする */
  copy: (text: string) => Promise<void>;
  /** コピー直後は true（timeout 後に false に戻る） */
  isCopied: boolean;
  /** コピーエラーが発生した場合のエラーオブジェクト */
  error: Error | null;
}

/**
 * クリップボードへのコピー機能を提供する Hook
 *
 * @example
 * const { copy, isCopied } = useClipboard();
 * return (
 *   <button onClick={() => copy(apiKey)}>
 *     {isCopied ? "コピーしました！" : "コピー"}
 *   </button>
 * );
 *
 * @example
 * // タイムアウトを 3 秒に変更
 * const { copy, isCopied } = useClipboard({ timeout: 3000 });
 */
export function useClipboard(options: UseClipboardOptions = {}): UseClipboardReturn {
  const { timeout = 2000 } = options;

  const [isCopied, setIsCopied] = useState(false);
  const [error, setError]       = useState<Error | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
      setError(null);

      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setIsCopied(false), timeout);
    } catch (err) {
      const e = err instanceof Error ? err : new Error(String(err));
      console.warn("[useClipboard] コピーに失敗しました:", e.message);
      setError(e);
      setIsCopied(false);
    }
  }, [timeout]);

  // アンマウント時にタイマーをクリア
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { copy, isCopied, error };
}

// 使用例:
// const { copy, isCopied } = useClipboard({ timeout: 2000 });
// <button onClick={() => copy(shareUrl)}>
//   {isCopied ? <CheckIcon /> : <CopyIcon />}
//   {isCopied ? "コピー済み" : "URLをコピー"}
// </button>
