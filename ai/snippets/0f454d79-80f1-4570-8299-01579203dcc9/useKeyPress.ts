/**
 * useKeyPress — キーボードショートカット / ホットキーを管理する Hook
 *
 * 用途:
 * - Escape でモーダルを閉じる
 * - Ctrl+K でコマンドパレットを開く
 * - 矢印キーでリスト移動
 * - j/k で Vim スタイルナビゲーション
 *
 * 設計:
 * - 修飾キー（ctrl / shift / alt / meta）の組み合わせに対応
 * - enabled フラグで一時無効化可能
 * - target を指定するとウィンドウ全体ではなく特定要素で検出
 */

import { useCallback, useEffect, useRef } from "react";

// ================================================================
// 型定義
// ================================================================

export interface KeyBinding {
  /** キー名（KeyboardEvent.key の値）例: "Escape", "k", "ArrowDown" */
  key: string;
  /** Ctrl/Cmd キー */
  ctrl?: boolean;
  /** Shift キー */
  shift?: boolean;
  /** Alt/Option キー */
  alt?: boolean;
  /** Meta キー（Mac の Cmd） */
  meta?: boolean;
}

export interface UseKeyPressOptions {
  /** false のときハンドラを無効化（デフォルト: true） */
  enabled?: boolean;
  /** "keydown"（デフォルト）/ "keyup" */
  event?: "keydown" | "keyup";
  /** デフォルト動作を preventDefault するか（デフォルト: false） */
  preventDefault?: boolean;
}

// ================================================================
// 単一キー検出
// ================================================================

/**
 * 指定キーが押された/離されたときにコールバックを呼ぶ
 *
 * @example
 * // Escape でモーダルを閉じる
 * useKeyPress("Escape", () => setIsOpen(false));
 *
 * @example
 * // Ctrl+K でコマンドパレットを開く
 * useKeyPress({ key: "k", ctrl: true }, openCommandPalette, { preventDefault: true });
 */
export function useKeyPress(
  binding: string | KeyBinding,
  handler: (event: KeyboardEvent) => void,
  options: UseKeyPressOptions = {},
): void {
  const { enabled = true, event = "keydown", preventDefault = false } = options;
  const savedHandler = useRef(handler);

  useEffect(() => {
    savedHandler.current = handler;
  });

  useEffect(() => {
    if (!enabled) return;

    const normalized: KeyBinding =
      typeof binding === "string" ? { key: binding } : binding;

    const listener = (e: KeyboardEvent) => {
      const ctrlMatch = normalized.ctrl ? (e.ctrlKey || e.metaKey) : !e.ctrlKey && !e.metaKey;
      // "?" や "/" などの記号キーは、キーボード配列によって Shift の有無が変わるため Shift を問わない
      const isSymbolKey = normalized.key.length === 1 && !/[A-Za-z0-9]/.test(normalized.key);
      const shiftMatch = normalized.shift ? e.shiftKey : isSymbolKey || !e.shiftKey;
      const altMatch = normalized.alt ? e.altKey : !e.altKey;

      if (
        e.key === normalized.key &&
        ctrlMatch &&
        shiftMatch &&
        altMatch
      ) {
        if (preventDefault) e.preventDefault();
        savedHandler.current(e);
      }
    };

    window.addEventListener(event, listener);
    return () => window.removeEventListener(event, listener);
  }, [binding, enabled, event, preventDefault]);
}

// ================================================================
// 複数ホットキー一括登録
// ================================================================

export interface HotkeyDefinition {
  binding: string | KeyBinding;
  handler: (event: KeyboardEvent) => void;
  options?: UseKeyPressOptions;
}

/**
 * 複数のホットキーを一括で登録する
 *
 * @example
 * useHotkeys([
 *   { binding: "Escape", handler: closeModal },
 *   { binding: { key: "k", ctrl: true }, handler: openSearch, options: { preventDefault: true } },
 *   { binding: { key: "s", ctrl: true }, handler: save, options: { preventDefault: true } },
 * ]);
 */
export function useHotkeys(hotkeys: HotkeyDefinition[]): void {
  const savedHotkeys = useRef(hotkeys);

  useEffect(() => {
    savedHotkeys.current = hotkeys;
  });

  const listener = useCallback((e: KeyboardEvent) => {
    for (const { binding, handler, options = {} } of savedHotkeys.current) {
      if (options.enabled === false) continue;
      const normalized: KeyBinding =
        typeof binding === "string" ? { key: binding } : binding;

      const ctrlMatch = normalized.ctrl ? (e.ctrlKey || e.metaKey) : !e.ctrlKey && !e.metaKey;
      const shiftMatch = normalized.shift ? e.shiftKey : !e.shiftKey;
      const altMatch = normalized.alt ? e.altKey : !e.altKey;

      if (e.key === normalized.key && ctrlMatch && shiftMatch && altMatch) {
        if (options.preventDefault) e.preventDefault();
        handler(e);
      }
    }
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [listener]);
}

// 使用例:
// // 単体
// useKeyPress("Escape", () => setIsOpen(false));
// useKeyPress({ key: "k", ctrl: true }, openSearch, { preventDefault: true });
//
// // 複数まとめて
// useHotkeys([
//   { binding: "Escape",              handler: closeModal },
//   { binding: { key: "k", ctrl: true }, handler: openSearch, options: { preventDefault: true } },
//   { binding: { key: "s", ctrl: true }, handler: save,        options: { preventDefault: true } },
// ]);
