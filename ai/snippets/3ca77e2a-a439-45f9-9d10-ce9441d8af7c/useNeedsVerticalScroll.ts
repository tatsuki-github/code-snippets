import { useLayoutEffect, useState, type RefObject } from 'react';
import { elementNeedsVerticalScroll } from './elementNeedsVerticalScroll';

/**
 * 対象要素の内容が高さに収まらないときだけ true。
 * 空チャット等で「無駄に縦スクロールできる」状態を避けるために使う。
 */
export function useNeedsVerticalScroll(
  elementRef: RefObject<HTMLElement | null>,
  observeKey?: string | number | boolean | null,
): boolean {
  const [needsScroll, setNeedsScroll] = useState(false);

  useLayoutEffect(() => {
    const el = elementRef.current;
    if (!el) {
      // effect 内の同期 setState を避け、次タスクで反映（react-hooks/set-state-in-effect）
      const t = window.setTimeout(() => setNeedsScroll(false), 0);
      return () => window.clearTimeout(t);
    }

    const measure = (): void => {
      setNeedsScroll(elementNeedsVerticalScroll(el));
    };

    measure();

    // jsdom 等 ResizeObserver 未実装環境では初回計測のみ
    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const ro = new ResizeObserver(() => {
      measure();
    });
    ro.observe(el);
    for (const child of Array.from(el.children)) {
      if (child instanceof Element) {
        ro.observe(child);
      }
    }

    return () => {
      ro.disconnect();
    };
  }, [elementRef, observeKey]);

  return needsScroll;
}
