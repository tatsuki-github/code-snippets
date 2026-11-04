let depth = 0;
let previousOverflow = '';

/**
 * モーダル表示中にページ背面のスクロールを止める。ネストしたダイアログにも対応するため参照カウントを使う。
 * @returns 解放関数（同一参照を複数回呼んでも 1 回分だけカウントが減る）
 */
export function acquireDialogBodyScrollLock(): () => void {
  if (depth === 0) {
    previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  depth += 1;
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    depth = Math.max(0, depth - 1);
    if (depth === 0) {
      document.body.style.overflow = previousOverflow;
    }
  };
}

/** テスト用: 深度と body スタイルをリセットする */
export function __resetDialogBodyScrollLockForTests(): void {
  document.body.style.overflow = '';
  depth = 0;
  previousOverflow = '';
}
