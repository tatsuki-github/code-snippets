// z-index値の定義
export const Z_INDEX = {
  header: 50,
  overlay: 60,
  mobileMenu: 70,
} as const;

// アニメーション時間（ミリ秒）
export const ANIMATION_DURATION = {
  fast: 150,
  normal: 300,
  slow: 500,
} as const;

// ブランドカラー（CSS変数参照）
export const COLORS = {
  green: 'var(--green-500)',
  greenLight: 'var(--green-100)',
  greenDark: 'var(--green-700)',
  mintgreen: 'var(--mint-200)',
  darkgray: 'var(--neutral-700)',
  darkgrayDarker: 'var(--neutral-900)',
  gray: 'var(--neutral-400)',
  mustard: 'var(--mustard-500)',
  mustardLight: 'var(--mustard-100)',
  white: 'var(--neutral-50)',
} as const;

// 5段階シャドウエレベーション
export const SHADOWS = {
  sm: 'var(--shadow-sm)',
  md: 'var(--shadow-md)',
  lg: 'var(--shadow-lg)',
  xl: 'var(--shadow-xl)',
  '2xl': 'var(--shadow-2xl)',
} as const;

// 共通スタイルクラス
export const COMMON_STYLES = {
  // フォーカスリング
  focusRing: 'focus:outline-none focus:ring-2 focus:ring-[var(--green-400)] focus:ring-offset-2',
  // トランジション
  transition: 'transition-all duration-200',
  // ボーダー
  border: 'border border-[var(--neutral-300)]',
  // 角丸
  rounded: 'rounded-lg',
  // カードシャドウ（エレベーション md）
  cardShadow: 'shadow-[var(--shadow-md)]',
  // ホバー時のシャドウ上昇
  cardHoverShadow: 'hover:shadow-[var(--shadow-lg)]',
  // ボタンの影
  buttonShadow: 'shadow-[0_2px_8px_rgba(94,107,58,0.3)]',
  buttonShadowHover: 'hover:shadow-[0_4px_12px_rgba(94,107,58,0.4)]',
} as const;

