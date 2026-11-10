type Rgb = [red: number, green: number, blue: number];
type Color = { rgb: Rgb; alpha: number };
export type TextContrastPair = { id: string; foreground: string; background: string; canvas?: string; sizePx: number; bold?: boolean };
export type TextContrastResult = { id: string; ratio: number; minimum: number; passes: boolean };

function parseColor(color: string): Color {
  if (typeof color !== 'string' || !/^#(?:[a-f\d]{3}|[a-f\d]{4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(color)) {
    throw new TypeError('expected an sRGB hex color');
  }
  const hex = color.slice(1);
  const full = hex.length <= 4 ? [...hex].map((char) => char + char).join('') : hex;
  const byte = (offset: number) => Number.parseInt(full.slice(offset, offset + 2), 16) / 255;
  return { rgb: [byte(0), byte(2), byte(4)], alpha: full.length === 8 ? byte(6) : 1 };
}

function composite(front: Color, behind: Rgb): Rgb {
  const channel = (i: number) => front.rgb[i] * front.alpha + behind[i] * (1 - front.alpha);
  return [channel(0), channel(1), channel(2)];
}

function luminance([r, g, b]: Rgb): number {
  const linear = (v: number) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2.2 AA 1.4.3 の文字色対背景色。フラットな sRGB の重なりを評価し、閾値判定では丸めない。 */
export function checkTextContrast(pair: TextContrastPair): TextContrastResult {
  if (typeof pair?.id !== 'string' || !pair.id || !Number.isFinite(pair.sizePx) || pair.sizePx <= 0
    || (pair.bold !== undefined && typeof pair.bold !== 'boolean')) {
    throw new TypeError('invalid text contrast pair');
  }
  const foreground = parseColor(pair.foreground);
  const background = parseColor(pair.background);
  const canvas = pair.canvas === undefined ? undefined : parseColor(pair.canvas);
  if ((canvas && canvas.alpha !== 1) || (background.alpha !== 1 && !canvas)) {
    throw new TypeError('translucent background requires an opaque canvas');
  }
  const behind = canvas ? composite(background, canvas.rgb) : background.rgb;
  const a = luminance(composite(foreground, behind));
  const b = luminance(behind);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const minimum = pair.sizePx >= (pair.bold ? 14 * 96 / 72 : 24) ? 3 : 4.5;
  return { id: pair.id, ratio, minimum, passes: ratio >= minimum };
}
