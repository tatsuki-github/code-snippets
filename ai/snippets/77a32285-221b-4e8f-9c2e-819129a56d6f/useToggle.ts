/**
 * useToggle — 真偽値の状態とトグル操作をまとめたフック
 *
 * 用途: モーダル・ドロワー・アコーディオンなどの開閉状態
 * - toggle / setTrue / setFalse は参照が安定（依存配列に入れても再実行されない）
 */

import { useCallback, useMemo, useState } from "react";

export function useToggle(initial = false) {
  const [value, setValue] = useState(initial);
  const toggle = useCallback(() => setValue((v) => !v), []);
  const setTrue = useCallback(() => setValue(true), []);
  const setFalse = useCallback(() => setValue(false), []);

  return useMemo(() => ({ value, toggle, setTrue, setFalse, set: setValue }), [value, toggle, setTrue, setFalse]);
}
