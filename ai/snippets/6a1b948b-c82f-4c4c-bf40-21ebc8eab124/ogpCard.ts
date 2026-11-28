/**
 * OGP 画像（1200×630）を SVG で生成する。記事タイトル・サイト名・著者から、SNS の共有カードを動的に作る。
 * 日本語の折り返し（全角=2・半角=1 の表示幅）、行数の上限と省略記号、XML のエスケープを含む。外部ライブラリ不要。
 * PNG が必要なら、SVG を resvg / sharp / ブラウザで変換する（フォントは変換側に用意する）。
 */
export type OgpOptions = { title: string; site?: string; author?: string; width?: number; height?: number; background?: string; foreground?: string; accent?: string; fontFamily?: string };

const isWide = (cp: number) => (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe6f) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) || cp >= 0x1f300;
/** 表示幅（全角 2・半角 1） */
export const displayWidth = (s: string) => [...s].reduce((w, ch) => w + (isWide(ch.codePointAt(0)!) ? 2 : 1), 0);

// 行頭に来てはいけない文字（句読点・閉じ括弧）を前の行に残す
const NO_LINE_START = new Set('、。，．）」』】〕！？!?,.)]:;ー…');
/** maxWidth（表示幅）で折り返す。maxLines を超えたら最後の行を … で切る */
export function wrapText(text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = '', w = 0;
  const chars = [...text.replace(/\s+/g, ' ').trim()];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    const cw = displayWidth(ch);
    if (w + cw > maxWidth && cur && !(NO_LINE_START.has(ch) && w + cw <= maxWidth + 2)) {
      lines.push(cur.trimEnd());
      cur = ''; w = 0;
      if (ch === ' ') continue;
    }
    cur += ch; w += cw;
  }
  if (cur) lines.push(cur.trimEnd());
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = [...kept[maxLines - 1]!];
  while (last.length && displayWidth(last.join('')) + 1 > maxWidth) last.pop();
  kept[maxLines - 1] = last.join('') + '…';
  return kept;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
// SVG の属性に入れる色は #hex か名前だけに限る
const color = (c: string | undefined, d: string) => (c && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/.test(c) ? c : d);

export function ogpSvg(o: OgpOptions): string {
  if (!o.title?.trim()) throw new Error('title が空です');
  const W = o.width ?? 1200, H = o.height ?? 630;
  const pad = Math.round(W * 0.07);
  const size = displayWidth(o.title) > 50 ? 56 : 68; // 長いタイトルは小さく
  const maxWidth = Math.floor((W - pad * 2) / (size / 2)); // 表示幅 1 = 文字サイズの半分
  const lines = wrapText(o.title, maxWidth, 4);
  const bg = color(o.background, '#0f172a'), fg = color(o.foreground, '#f8fafc'), ac = color(o.accent, '#38bdf8');
  const font = (o.fontFamily ?? "'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif").replace(/[<>&"]/g, '');
  const lh = Math.round(size * 1.35);
  const top = Math.round((H - lines.length * lh) / 2) + size * 0.8 - 20;
  const texts = lines.map((l, i) => `<text x="${pad}" y="${top + i * lh}" font-size="${size}" font-weight="700" fill="${fg}">${esc(l)}</text>`).join('');
  const footer = [o.site, o.author].filter((x): x is string => !!x).map(esc).join('  ·  ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${font}"><rect width="${W}" height="${H}" fill="${bg}"/><rect x="${pad}" y="${pad - 8}" width="96" height="8" rx="4" fill="${ac}"/>${texts}${footer ? `<text x="${pad}" y="${H - pad}" font-size="30" fill="${ac}">${footer}</text>` : ''}</svg>`;
}
