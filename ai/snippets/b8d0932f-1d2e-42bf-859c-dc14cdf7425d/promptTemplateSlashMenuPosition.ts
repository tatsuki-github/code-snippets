/**
 * `/` 変数候補メニューの viewport fixed 座標計算。
 * モバイル（特に iOS）ではキャレット矩形がエディタ外（原点付近）になることがあるため、
 * エディタ近傍でない矩形は破棄し、エディタ下端付近へフォールバックする。
 */

export type RectLike = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
};

export type ViewportMetrics = {
  /** visual / layout viewport の幅 */
  width: number;
  height: number;
  /** visualViewport.offsetTop（キーボード表示時など） */
  offsetTop: number;
  offsetLeft: number;
};

export type SlashMenuFixedPosition = {
  top: number;
  left: number;
  placeAbove: boolean;
};

export const SLASH_MENU_MAX_HEIGHT_PX = 192;
const DEFAULT_MENU_MIN_WIDTH_PX = 160;
const CARET_NEAR_EDITOR_PAD_PX = 32;

/** キャレット矩形がエディタ近傍か（場外・原点誤測を除外） */
export function isCaretRectNearEditor(
  caret: Pick<RectLike, 'top' | 'bottom' | 'left' | 'right'>,
  editor: Pick<RectLike, 'top' | 'bottom' | 'left' | 'right'>,
  padPx: number = CARET_NEAR_EDITOR_PAD_PX,
): boolean {
  if (caret.bottom < editor.top - padPx) return false;
  if (caret.top > editor.bottom + padPx) return false;
  if (caret.right < editor.left - padPx) return false;
  if (caret.left > editor.right + padPx) return false;
  return true;
}

/** ゼロサイズでない & エディタ近傍なら利用可能 */
export function isUsableCaretRect(
  caret: RectLike | null | undefined,
  editor: Pick<RectLike, 'top' | 'bottom' | 'left' | 'right'>,
): caret is RectLike {
  if (!caret) return false;
  if (caret.width === 0 && caret.height === 0) return false;
  return isCaretRectNearEditor(caret, editor);
}

/**
 * キャレット（またはエディタ下端）基準で slash メニューの fixed 座標を返す。
 * キャレットが場外のときはエディタ下端付近に寄せる。
 * top/left は getBoundingClientRect と同系の client 座標（position:fixed にそのまま渡す）。
 */
export function positionSlashMenuInViewport(args: {
  caretRect: RectLike | null;
  editorRect: RectLike;
  viewport: ViewportMetrics;
  menuMaxHeightPx?: number;
  menuMinWidthPx?: number;
}): SlashMenuFixedPosition {
  const menuMaxHeightPx = args.menuMaxHeightPx ?? SLASH_MENU_MAX_HEIGHT_PX;
  const menuMinWidthPx = args.menuMinWidthPx ?? DEFAULT_MENU_MIN_WIDTH_PX;
  const { caretRect, editorRect, viewport } = args;

  const anchor: Pick<RectLike, 'top' | 'bottom' | 'left'> = isUsableCaretRect(
    caretRect,
    editorRect,
  )
    ? caretRect
    : {
        // 入力中は下端付近にキャレットがあることが多い
        top: Math.max(editorRect.top, editorRect.bottom - 28),
        bottom: editorRect.bottom,
        left: editorRect.left + 8,
      };

  // visualViewport の可視領域（layout client 座標）
  const viewLeft = viewport.offsetLeft;
  const viewTop = viewport.offsetTop;
  const viewRight = viewLeft + viewport.width;
  const viewBottom = viewTop + viewport.height;

  const left = Math.min(
    Math.max(viewLeft + 8, anchor.left),
    Math.max(viewLeft + 8, viewRight - menuMinWidthPx),
  );

  const spaceBelow = viewBottom - anchor.bottom;
  const spaceAbove = anchor.top - viewTop;
  const placeAbove =
    spaceBelow < menuMaxHeightPx && spaceAbove > Math.min(spaceBelow, menuMaxHeightPx);

  if (placeAbove) {
    return { top: anchor.top - 4, left, placeAbove: true };
  }
  return { top: anchor.bottom + 4, left, placeAbove: false };
}

/** window / visualViewport からメトリクスを読む */
export function readViewportMetrics(
  win: Pick<Window, 'innerWidth' | 'innerHeight' | 'visualViewport'> = window,
): ViewportMetrics {
  const vv = win.visualViewport;
  if (vv) {
    return {
      width: vv.width,
      height: vv.height,
      offsetTop: vv.offsetTop,
      offsetLeft: vv.offsetLeft,
    };
  }
  return {
    width: win.innerWidth,
    height: win.innerHeight,
    offsetTop: 0,
    offsetLeft: 0,
  };
}
