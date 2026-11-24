/**
 * useUndoRedo — 状態の履歴を持ち、元に戻す / やり直す（エディタ・フォーム・描画・並べ替え）
 *
 * 設計参考: use-undo, Redux の undo 履歴パターン（past / present / future）
 * - set で履歴に積み、undo / redo で行き来する。新しく set すると future は捨てる。limit 件を超えた古い履歴は捨てる
 * - 連続入力をひとまとまりにする merge（例: 同じ欄への 1 文字ずつの入力を 1 回の取り消しにする）
 * - Ctrl/⌘+Z・Ctrl/⌘+Shift+Z・Ctrl+Y のショートカットは hotkeys: true で有効（入力欄の中では各欄の標準の取り消しを優先）
 * - 履歴の操作は純粋関数 historyReducer（テスト・Redux への移植がしやすい）
 */

import { useCallback, useEffect, useReducer } from "react";

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
  /** 直前の set のまとめキー（merge 用） */
  group?: string;
}

export type HistoryAction<T> = { type: "set"; value: T | ((prev: T) => T); group?: string; limit: number } | { type: "undo" } | { type: "redo" } | { type: "reset"; value: T };

export function historyReducer<T>(h: History<T>, a: HistoryAction<T>): History<T> {
  switch (a.type) {
    case "set": {
      // T 自体が関数の場合は、更新関数と区別できないので set(() => fn) の形で渡す
      const value = typeof a.value === "function" ? (a.value as (prev: T) => T)(h.present) : a.value;
      if (Object.is(value, h.present)) return h;
      // 同じまとめキーの連続した変更は、直前の履歴を増やさず present だけ差し替える
      if (a.group !== undefined && a.group === h.group) return { ...h, present: value, future: [] };
      const past = [...h.past, h.present];
      return { past: past.length > a.limit ? past.slice(past.length - a.limit) : past, present: value, future: [], group: a.group };
    }
    case "undo": {
      if (h.past.length === 0) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1]!, future: [h.present, ...h.future] };
    }
    case "redo": {
      if (h.future.length === 0) return h;
      return { past: [...h.past, h.present], present: h.future[0]!, future: h.future.slice(1) };
    }
    case "reset":
      return { past: [], present: a.value, future: [] };
  }
}

interface Options {
  /** 保持する過去の件数 */
  limit?: number;
  /** Ctrl/⌘+Z などのショートカットを登録する */
  hotkeys?: boolean;
}

const isEditable = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function useUndoRedo<T>(initial: T, { limit = 100, hotkeys = false }: Options = {}) {
  const [h, dispatch] = useReducer(historyReducer<T>, { past: [], present: initial, future: [] });

  const set = useCallback((value: T | ((prev: T) => T), group?: string) => {
    dispatch({ type: "set", value, group, limit });
  }, [limit]);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const redo = useCallback(() => dispatch({ type: "redo" }), []);
  const reset = useCallback((value: T) => dispatch({ type: "reset", value }), []);

  useEffect(() => {
    if (!hotkeys) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || isEditable(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((k === "z" && e.shiftKey) || (k === "y" && e.ctrlKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkeys, undo, redo]);

  return { value: h.present, set, undo, redo, reset, canUndo: h.past.length > 0, canRedo: h.future.length > 0, history: h };
}
