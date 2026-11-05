/**
 * useHeaderHeight — 固定ヘッダーの実際の高さを取得
 *
 * SSR/CSR 対応: mounted フラグで初回レンダリングのずれを防ぐ。
 * ResizeObserver の代わりに window resize + 遅延タイマーで補完。
 *
 * 使用例:
 * const { height, mounted } = useHeaderHeight();
 * // mounted が true になるまで CSS デフォルト値 (64px) を使用
 * <main style={{ paddingTop: height }}>...</main>
 */

import { useState, useEffect } from 'react';

const DEFAULT_HEADER_HEIGHT = 64; // h-16 = 4rem = 64px

export function useHeaderHeight() {
  const [height, setHeight] = useState(DEFAULT_HEADER_HEIGHT);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const updateHeight = () => {
      const header = document.querySelector('header');
      if (header) {
        const rect = header.getBoundingClientRect();
        setHeight(rect.height);
      }
    };

    updateHeight();

    // フォント読み込みなど非同期レンダリング後の補完
    const timeoutId1 = setTimeout(updateHeight, 100);
    const timeoutId2 = setTimeout(updateHeight, 300);

    window.addEventListener('resize', updateHeight);

    return () => {
      clearTimeout(timeoutId1);
      clearTimeout(timeoutId2);
      window.removeEventListener('resize', updateHeight);
    };
  }, [mounted]);

  return { height, mounted };
}
