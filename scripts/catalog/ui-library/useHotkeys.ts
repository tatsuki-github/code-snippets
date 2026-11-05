/**
 * useHotkeys — "mod+k"・"shift+/" 形式のキーボードショートカットを登録するフック
 *
 * 設計参考: shadcn/ui Command の Ctrl/⌘+K 登録、Vuetify の v-hotkey
 * - mod は macOS では ⌘、その他では Ctrl。入力欄にフォーカス中は既定で無効（allowInInput で解除）
 * - "?" など記号キーは Shift の有無を問わず一致する（キーボード配列差の吸収）
 */

import { useEffect, useRef } from "react";

interface Options {
  allowInInput?: boolean;
  preventDefault?: boolean;
  enabled?: boolean;
}

const isMac = () => typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

export function matchesHotkey(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.toLowerCase().split("+").map((p) => p.trim());
  const key = parts[parts.length - 1];
  const mods = new Set(parts.slice(0, -1));
  const wantMod = mods.has("mod");
  const meta = mods.has("meta") || (wantMod && isMac());
  const ctrl = mods.has("ctrl") || (wantMod && !isMac());
  // "?" や "/" のような記号キーは、配列によって Shift の有無が変わる（US 配列の Shift+/ は key="?"）ため Shift を問わない
  const symbol = key.length === 1 && !/[a-z0-9]/.test(key);
  const shiftOk = symbol || e.shiftKey === mods.has("shift");
  const keyOk = e.key.toLowerCase() === key || (symbol && mods.has("shift") && key === "/" && e.key === "?");
  return e.metaKey === meta && e.ctrlKey === ctrl && e.altKey === mods.has("alt") && shiftOk && keyOk;
}

export function useHotkeys(bindings: Record<string, (e: KeyboardEvent) => void>, { allowInInput = false, preventDefault = true, enabled = true }: Options = {}) {
  const ref = useRef(bindings);
  ref.current = bindings;

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.isContentEditable || /^(input|textarea|select)$/i.test(target.tagName));
      if (typing && !allowInInput) return;
      for (const [combo, handler] of Object.entries(ref.current)) {
        if (matchesHotkey(e, combo)) {
          if (preventDefault) e.preventDefault();
          handler(e);
          return;
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [allowInInput, preventDefault, enabled]);
}
