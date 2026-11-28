/**
 * useDraft — 入力中の下書きの自動保存と復元（localStorage）
 *
 * 用途: 長い問い合わせフォーム・記事の編集・メールの作成。誤って閉じても、戻ってきたら続きから
 * - value が変わるたび、delay ミリ秒の入力停止後に保存（保存しすぎない）
 * - restored: 保存済みの下書き（初回の描画時に読み込み。無ければ undefined）
 * - clear(): 送信できたら下書きを消す。isDirty: 保存済みと異なるか
 * - 保存先が使えない（プライベートモード・容量超過）ときも例外にしない
 */
import { useCallback, useEffect, useRef, useState } from "react";

export function useDraft<T>(key: string, value: T, opts: { delay?: number; isEmpty?: (v: T) => boolean } = {}) {
  const storageKey = `draft:${key}`;
  const [restored] = useState<{ value: T; savedAt: number } | undefined>(() => {
    try {
      const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as { value: T; savedAt: number }) : undefined;
    } catch {
      return undefined; // 壊れた JSON・保存先が使えない
    }
  });
  const [savedAt, setSavedAt] = useState<number | null>(restored?.savedAt ?? null);
  const first = useRef(true);
  const cleared = useRef(false);

  useEffect(() => {
    if (first.current) { first.current = false; return; } // 復元した直後の値は保存し直さない
    cleared.current = false;
    const t = setTimeout(() => {
      if (cleared.current) return;
      try {
        if (opts.isEmpty?.(value)) { localStorage.removeItem(storageKey); setSavedAt(null); return; }
        const now = Date.now();
        localStorage.setItem(storageKey, JSON.stringify({ value, savedAt: now }));
        setSavedAt(now);
      } catch {
        /* 容量超過などは黙って諦める */
      }
    }, opts.delay ?? 800);
    return () => clearTimeout(t);
  }, [value, storageKey, opts.delay, opts.isEmpty]);

  const clear = useCallback(() => {
    cleared.current = true;
    try { localStorage.removeItem(storageKey); } catch { /* 無視 */ }
    setSavedAt(null);
  }, [storageKey]);

  return { restored: restored?.value, restoredAt: restored?.savedAt, savedAt, clear };
}
