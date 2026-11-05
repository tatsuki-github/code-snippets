/**
 * useFocusTrap — モーダル・ドロップダウンのフォーカストラップ
 *
 * アクセシビリティ要件（WCAG 2.4.3 Focus Order）:
 * - コンテナ内でのみ Tab / Shift+Tab が循環する
 * - オープン時は最初のフォーカス可能要素（または指定セレクタ）にフォーカス
 * - クローズ時はフォーカスを開く前の要素に戻す
 *
 * 使用例:
 * const ref = useRef<HTMLDivElement>(null);
 * useFocusTrap(ref);                              // 最初のフォーカス可能要素
 * useFocusTrap(ref, '[data-autofocus]');          // 特定要素にフォーカス
 */

import { useEffect } from 'react';

export function useFocusTrap(
  containerRef: React.RefObject<HTMLElement | null>,
  initialFocusSelector?: string
) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const focusableSelectors = [
      'a[href]',
      'button:not([disabled])',
      'textarea:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ];

    const getFocusable = () =>
      Array.from(container.querySelectorAll<HTMLElement>(focusableSelectors.join(',')));

    const previouslyFocused = document.activeElement as HTMLElement | null;

    // 初期フォーカス
    const initialTarget = initialFocusSelector
      ? container.querySelector<HTMLElement>(initialFocusSelector)
      : getFocusable()[0];
    initialTarget?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (e.shiftKey) {
        if (active === first || !container.contains(active)) {
          last.focus();
          e.preventDefault();
        }
      } else {
        if (active === last) {
          first.focus();
          e.preventDefault();
        }
      }
    };

    container.addEventListener('keydown', onKeyDown);
    return () => {
      container.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus(); // フォーカスを元の要素に戻す
    };
  }, [containerRef, initialFocusSelector]);
}
