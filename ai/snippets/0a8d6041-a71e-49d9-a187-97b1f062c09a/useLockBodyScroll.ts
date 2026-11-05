/**
 * useLockBodyScroll — モーダル・メニュー開閉時の body スクロール停止
 *
 * lock が true の間 body.style.overflow = 'hidden' を設定し、
 * クリーンアップ時に元の値に戻す。
 *
 * 使用例:
 * useLockBodyScroll(isModalOpen);
 * useLockBodyScroll(isMobileMenuOpen);
 */

import { useEffect } from 'react';

export function useLockBodyScroll(lock: boolean) {
  useEffect(() => {
    if (lock) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [lock]);
}
