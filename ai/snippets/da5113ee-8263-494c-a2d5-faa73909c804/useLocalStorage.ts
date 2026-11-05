/**
 * useLocalStorage — 型安全な localStorage Hook
 *
 * 設計原則（Effective TypeScript 項目46）:
 * - JSON.parse の結果を unknown で受け取り、型検証してから使用
 * - パース失敗時は初期値にフォールバック（クラッシュしない）
 * - SSR 環境（window が undefined）にも対応
 */

import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from "react";
import { isString } from "./type-guards";

type Serializable =
  | string
  | number
  | boolean
  | null
  | Serializable[]
  | { [key: string]: Serializable };

interface UseLocalStorageOptions<T> {
  /** パース時の検証関数（unknown → T | null）。失敗すると initialValue にフォールバック */
  validate?: (raw: unknown) => T | null;
  /** シリアライズ関数（デフォルト: JSON.stringify） */
  serialize?: (value: T) => string;
  /** デシリアライズ関数（デフォルト: JSON.parse） */
  deserialize?: (raw: string) => unknown;
}

type UseLocalStorageReturn<T> = [
  value: T,
  setValue: Dispatch<SetStateAction<T>>,
  removeValue: () => void
];

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function useLocalStorage<T extends Serializable>(
  key: string,
  initialValue: T,
  options: UseLocalStorageOptions<T> = {}
): UseLocalStorageReturn<T> {
  const {
    validate,
    serialize = JSON.stringify,
    deserialize = JSON.parse,
  } = options;

  // initialValue を ref で保持して参照型でも依存配列が安定するようにする
  const initialValueRef = useRef(initialValue);

  const readFromStorage = useCallback((): T => {
    const storage = getStorage();
    if (!storage) return initialValueRef.current;

    try {
      const raw = storage.getItem(key);
      if (!isString(raw)) return initialValueRef.current;

      const parsed: unknown = deserialize(raw);

      if (validate) {
        const validated = validate(parsed);
        return validated !== null ? validated : initialValueRef.current;
      }

      return parsed as T;
    } catch {
      return initialValueRef.current;
    }
  }, [key, validate, deserialize]);

  const [storedValue, setStoredValue] = useState<T>(readFromStorage);

  const setValue: Dispatch<SetStateAction<T>> = useCallback(
    (valueOrUpdater) => {
      setStoredValue((prev) => {
        const next =
          typeof valueOrUpdater === "function"
            ? (valueOrUpdater as (prev: T) => T)(prev)
            : valueOrUpdater;

        const storage = getStorage();
        if (storage) {
          try {
            storage.setItem(key, serialize(next));
          } catch {
            // QuotaExceededError 等 — 無視して状態だけ更新
          }
        }

        return next;
      });
    },
    [key, serialize]
  );

  const removeValue = useCallback(() => {
    setStoredValue(initialValueRef.current);
    getStorage()?.removeItem(key);
  }, [key]);

  // ストレージイベント（別タブからの変更）を同期
  useEffect(() => {
    function handleStorageEvent(e: StorageEvent) {
      if (e.key === key) {
        setStoredValue(readFromStorage());
      }
    }
    window.addEventListener("storage", handleStorageEvent);
    return () => window.removeEventListener("storage", handleStorageEvent);
  }, [key, readFromStorage]);

  return [storedValue, setValue, removeValue];
}

// ================================================================
// 使用例
// ================================================================

/*
// シンプルな使用
const [theme, setTheme] = useLocalStorage("theme", "light");

// 検証付き（不正な値はフォールバック）
type Theme = "light" | "dark";
const THEMES = ["light", "dark"] as const;

const [theme, setTheme] = useLocalStorage<Theme>("theme", "light", {
  validate: (raw): Theme | null =>
    THEMES.includes(raw as Theme) ? (raw as Theme) : null,
});

// オブジェクトの保存
interface Preferences {
  fontSize: number;
  language: string;
}

const [prefs, setPrefs] = useLocalStorage<Preferences>("prefs", {
  fontSize: 14,
  language: "ja",
});

// 更新（updater 関数形式）
setPrefs(prev => ({ ...prev, fontSize: 16 }));
*/
