/**
 * usePrevious — 直前のレンダーの値を返すフック
 *
 * 用途: 値の増減方向の判定、変更検知、アニメーションの起点保持
 * - 初回は undefined。値が変わった次のレンダーで更新される
 */

import { useEffect, useRef } from "react";

export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined);

  useEffect(() => {
    ref.current = value;
  }, [value]);

  return ref.current;
}
