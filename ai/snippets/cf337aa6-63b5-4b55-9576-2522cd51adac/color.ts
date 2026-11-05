/**
 * color — カラー操作ユーティリティ
 *
 * 外部ライブラリ不要（chroma-js / tinycolor2 不使用）の純粋関数集。
 * HEX / RGB / HSL の相互変換・明暗調整・WCAG コントラスト比計算。
 *
 * 収録関数:
 * - hexToRgb       : HEX → RGB オブジェクト
 * - rgbToHex       : RGB → HEX 文字列
 * - hexToHsl       : HEX → HSL オブジェクト
 * - hslToHex       : HSL → HEX 文字列
 * - lighten        : 色を明るくする（HSL の L を増加）
 * - darken         : 色を暗くする（HSL の L を減少）
 * - alpha          : rgba() 文字列を生成
 * - mix            : 2色を指定割合でミックス
 * - isLight        : 明るい色かどうか（テキスト色の自動選択に）
 * - contrastRatio  : WCAG コントラスト比
 * - getAccessibleTextColor : 背景色に対して白 or 黒を返す
 */

// ================================================================
// 型定義
// ================================================================

export interface RGB {
  r: number; // 0-255
  g: number; // 0-255
  b: number; // 0-255
}

export interface HSL {
  h: number; // 0-360
  s: number; // 0-100
  l: number; // 0-100
}

// ================================================================
// HEX ↔ RGB
// ================================================================

/**
 * HEX カラーコードを RGB に変換する
 *
 * @example
 * hexToRgb("#ff6600");          // { r: 255, g: 102, b: 0 }
 * hexToRgb("#f60");             // { r: 255, g: 102, b: 0 }
 */
export function hexToRgb(hex: string): RGB | null {
  const normalized = hex.replace(/^#/, "");
  const full =
    normalized.length === 3
      ? normalized.split("").map(c => c + c).join("")
      : normalized;

  if (full.length !== 6) return null;

  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 0xff,
    g: (num >> 8) & 0xff,
    b: num & 0xff,
  };
}

/**
 * RGB を HEX カラーコードに変換する
 *
 * @example
 * rgbToHex({ r: 255, g: 102, b: 0 }); // "#ff6600"
 */
export function rgbToHex({ r, g, b }: RGB): string {
  return (
    "#" +
    [r, g, b]
      .map(v => Math.round(v).toString(16).padStart(2, "0"))
      .join("")
  );
}

// ================================================================
// HEX ↔ HSL
// ================================================================

/**
 * HEX カラーコードを HSL に変換する
 *
 * @example
 * hexToHsl("#336699"); // { h: 210, s: 50, l: 40 }
 */
export function hexToHsl(hex: string): HSL | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  return rgbToHsl(rgb);
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;

  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) return { h: 0, s: 0, l: Math.round(l * 100) };

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let h = 0;
  if (max === rn) h = ((gn - bn) / delta + (gn < bn ? 6 : 0)) / 6;
  else if (max === gn) h = ((bn - rn) / delta + 2) / 6;
  else h = ((rn - gn) / delta + 4) / 6;

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToHex({ h, s, l }: HSL): string {
  return rgbToHex(hslToRgb({ h, s, l }));
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;

  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; }
  else if (h < 120) { r = x; g = c; }
  else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; }
  else if (h < 300) { r = x; b = c; }
  else { r = c; b = x; }

  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

// ================================================================
// 明暗調整
// ================================================================

/**
 * 色を明るくする（L を amount % 増加）
 *
 * @example
 * lighten("#336699", 0.1); // L を 10pt 上げた HEX
 */
export function lighten(hex: string, amount: number): string {
  const hsl = hexToHsl(hex);
  if (!hsl) return hex;
  return hslToHex({ ...hsl, l: Math.min(100, hsl.l + amount * 100) });
}

/**
 * 色を暗くする（L を amount % 減少）
 *
 * @example
 * darken("#336699", 0.1); // L を 10pt 下げた HEX
 */
export function darken(hex: string, amount: number): string {
  const hsl = hexToHsl(hex);
  if (!hsl) return hex;
  return hslToHex({ ...hsl, l: Math.max(0, hsl.l - amount * 100) });
}

/**
 * rgba() CSS 文字列を生成する
 *
 * @example
 * alpha("#336699", 0.5); // "rgba(51, 102, 153, 0.5)"
 */
export function alpha(hex: string, opacity: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return hex;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opacity})`;
}

/**
 * 2色を指定割合でミックスする（t=0 で hex1、t=1 で hex2）
 *
 * @example
 * mix("#ffffff", "#000000", 0.5); // "#808080"
 */
export function mix(hex1: string, hex2: string, t: number): string {
  const a = hexToRgb(hex1) ?? { r: 0, g: 0, b: 0 };
  const b = hexToRgb(hex2) ?? { r: 0, g: 0, b: 0 };
  return rgbToHex({
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  });
}

// ================================================================
// アクセシビリティ（WCAG 2.1）
// ================================================================

/** 相対輝度を計算する（WCAG 2.1） */
function relativeLuminance({ r, g, b }: RGB): number {
  const toLinear = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG 2.1 コントラスト比を返す（1〜21）
 * - AA 基準: テキスト 4.5:1 以上、大文字テキスト 3:1 以上
 * - AAA 基準: テキスト 7:1 以上
 *
 * @example
 * contrastRatio("#ffffff", "#000000"); // 21
 * contrastRatio("#ffffff", "#336699"); // ~4.6 (AA 通過)
 */
export function contrastRatio(fg: string, bg: string): number {
  const fgRgb = hexToRgb(fg);
  const bgRgb = hexToRgb(bg);
  if (!fgRgb || !bgRgb) return 1;

  const l1 = relativeLuminance(fgRgb);
  const l2 = relativeLuminance(bgRgb);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * 背景色に対して可読性の高いテキスト色（黒 or 白）を返す
 *
 * @example
 * getAccessibleTextColor("#336699"); // "#ffffff"（白の方がコントラスト高い）
 * getAccessibleTextColor("#ffff00"); // "#000000"（黒の方がコントラスト高い）
 */
export function getAccessibleTextColor(backgroundHex: string): "#ffffff" | "#000000" {
  const whiteContrast = contrastRatio("#ffffff", backgroundHex);
  const blackContrast = contrastRatio("#000000", backgroundHex);
  return whiteContrast >= blackContrast ? "#ffffff" : "#000000";
}

/**
 * 色が明るいかどうかを返す（明るい背景なら true）
 *
 * @example
 * isLight("#ffffff"); // true
 * isLight("#000000"); // false
 */
export function isLight(hex: string): boolean {
  return getAccessibleTextColor(hex) === "#000000";
}

// 使用例:
// hexToRgb("#336699");                    // { r: 51, g: 102, b: 153 }
// lighten("#336699", 0.2);               // より明るい青
// alpha("#336699", 0.5);                 // "rgba(51, 102, 153, 0.5)"
// getAccessibleTextColor(brandColor);    // 自動でテキスト色を選択
// contrastRatio("#fff", "#336699") > 4.5; // WCAG AA 準拠チェック
