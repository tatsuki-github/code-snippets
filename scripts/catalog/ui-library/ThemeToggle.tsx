/**
 * ThemeToggle / useColorScheme — ライト・ダーク・端末の設定に合わせる、の 3 択で表示テーマを切り替える
 *
 * 設計参考: shadcn/ui Mode Toggle（next-themes）, Mantine useMantineColorScheme, Vuetify useTheme
 * - 選んだ設定は localStorage に保存し、<html> に dark クラスと color-scheme を付ける（Tailwind の darkMode: "class"）
 * - 「端末の設定」のときは prefers-color-scheme の変化に追従する。別タブで変えた設定も storage イベントで反映
 * - 初回描画のちらつき（白 → 黒）を防ぐため、themeInitScript を <head> の先頭で同期実行する
 * - SSR では "system" として描画し、マウント後に保存値へ合わせる（ハイドレーションの不一致を避ける）
 * - localStorage が使えない環境（プライベートモード・ブロック）でも例外にしない
 */

import { useCallback, useEffect, useSyncExternalStore } from "react";

export type ColorScheme = "light" | "dark" | "system";
const KEY = "color-scheme";

/** 保存値を読む。壊れた値・読めない環境は "system" */
export function readPreference(storage: Pick<Storage, "getItem"> | null | undefined = typeof localStorage !== "undefined" ? localStorage : null): ColorScheme {
  try {
    const v = storage?.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system";
  }
}

export const resolveScheme = (pref: ColorScheme, systemDark: boolean): "light" | "dark" => (pref === "system" ? (systemDark ? "dark" : "light") : pref);

export function applyScheme(resolved: "light" | "dark", root: HTMLElement = document.documentElement) {
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

/** <head> の先頭で実行する初期化スクリプト（dangerouslySetInnerHTML や <script> にそのまま入れる） */
export const themeInitScript = `(function(){try{var p=localStorage.getItem("${KEY}");var d=p==="dark"||((p!=="light")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})();`;

const query = "(prefers-color-scheme: dark)";
const subscribeSystem = (cb: () => void) => {
  const mq = window.matchMedia?.(query);
  mq?.addEventListener?.("change", cb);
  return () => mq?.removeEventListener?.("change", cb);
};
const systemSnapshot = () => window.matchMedia?.(query).matches ?? false;

// 設定はモジュール内で共有する（同じ画面に ThemeToggle が複数あっても同期する）
let memory: ColorScheme | null = null; // localStorage に保存できない環境でも今の画面では効かせる
const listeners = new Set<() => void>();
const subscribePref = (cb: () => void) => {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    memory = null; // 別タブで変わった値を読み直す
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
};
const prefSnapshot = () => memory ?? readPreference();

export function setColorScheme(next: ColorScheme) {
  memory = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    /* 保存できなくても今の画面には反映する */
  }
  listeners.forEach((l) => l());
}

export function useColorScheme() {
  // SSR とハイドレーション中は "system"、その後に保存値へ合わせる
  const preference = useSyncExternalStore(subscribePref, prefSnapshot, () => "system" as ColorScheme);
  const systemDark = useSyncExternalStore(subscribeSystem, systemSnapshot, () => false);
  const resolved = resolveScheme(preference, systemDark);

  useEffect(() => applyScheme(resolved), [resolved]);

  const setPreference = useCallback((next: ColorScheme) => setColorScheme(next), []);
  return { preference, resolved, setPreference };
}

const OPTIONS: { value: ColorScheme; label: string; icon: string }[] = [
  { value: "light", label: "ライト", icon: "☀" },
  { value: "dark", label: "ダーク", icon: "☾" },
  { value: "system", label: "端末の設定", icon: "🖥" },
];

export function ThemeToggle({ showLabels = false, className = "" }: { showLabels?: boolean; className?: string }) {
  const { preference, setPreference } = useColorScheme();
  function onKeyDown(e: React.KeyboardEvent) {
    const i = OPTIONS.findIndex((o) => o.value === preference);
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = OPTIONS[(i + d + OPTIONS.length) % OPTIONS.length];
    setPreference(next.value);
    (e.currentTarget.querySelector(`[data-value="${next.value}"]`) as HTMLElement | null)?.focus();
  }
  return (
    <div role="radiogroup" aria-label="表示テーマ" onKeyDown={onKeyDown} className={["inline-flex rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-600 dark:bg-slate-800", className].join(" ")}>
      {OPTIONS.map((o) => {
        const on = preference === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-value={o.value}
            aria-checked={on}
            aria-label={showLabels ? undefined : o.label}
            tabIndex={on ? 0 : -1}
            onClick={() => setPreference(o.value)}
            className={["flex items-center gap-1 rounded-md px-2.5 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-blue-500", on ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"].join(" ")}
          >
            <span aria-hidden>{o.icon}</span>
            {showLabels && o.label}
          </button>
        );
      })}
    </div>
  );
}
