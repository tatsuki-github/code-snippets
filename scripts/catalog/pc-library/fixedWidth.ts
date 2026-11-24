/**
 * 固定長レコードの読み書き（銀行・基幹システム・メインフレーム連携の「1 行 N バイト」のファイル）
 *
 * - 項目の並び（名前・バイト数・種類）を宣言して、1 行を読み（parseRecord）・書く（formatRecord）
 * - 幅は Shift_JIS のバイト数で数える: ASCII と半角カナは 1、それ以外（全角）は 2。全角文字の途中で切れる位置はエラー
 * - text: 左詰め・右を空白で埋める（right: 'pad-left' で右詰め）。number: 右詰め・左を 0 で埋める（負数は不可）
 * - 書くときに幅を超える値はエラー（黙って切り捨てない。truncate: true の項目だけ切り捨てる）
 * - バイト列との変換は encodeSjisSingleByte / decodeSjisSingleByte（ASCII と半角カナだけの 1 バイト文字。全銀・JIS X 0201 用）
 */

export type FieldType = 'text' | 'number';

export interface Field {
  name: string;
  width: number;
  type?: FieldType;
  /** text の詰め方（既定は左詰め） */
  align?: 'left' | 'right';
  /** 書くときに幅を超えたら切り捨てる（既定はエラー） */
  truncate?: boolean;
  /** 書くときの固定値（データ区分など） */
  value?: string | number;
}

export type Layout = Field[];

export class FixedWidthError extends Error {
  constructor(message: string, readonly field?: string, readonly line?: number) {
    super(message);
    this.name = 'FixedWidthError';
  }
}

/** Shift_JIS でのバイト数（ASCII・半角カナは 1、その他は 2） */
export const charBytes = (ch: string) => {
  const c = ch.codePointAt(0)!;
  return c <= 0x7f || (c >= 0xff61 && c <= 0xff9f) ? 1 : 2;
};
export const byteLength = (s: string) => [...s].reduce((n, ch) => n + charBytes(ch), 0);

export const recordWidth = (layout: Layout) => layout.reduce((n, f) => n + f.width, 0);

/** バイト幅で切り出す。全角文字をまたぐ位置ならエラー */
function sliceBytes(s: string, start: number, width: number, field: string): string {
  let pos = 0;
  let out = '';
  for (const ch of s) {
    const b = charBytes(ch);
    if (pos >= start && pos + b <= start + width) out += ch;
    else if (pos < start + width && pos + b > start) throw new FixedWidthError(`全角文字が項目の境目をまたいでいます（${field}）`, field);
    pos += b;
    if (pos >= start + width) break;
  }
  return out;
}

export function parseRecord(line: string, layout: Layout, { lineNo, strictLength = true }: { lineNo?: number; strictLength?: boolean } = {}): Record<string, string | number> {
  const total = recordWidth(layout);
  const len = byteLength(line);
  if (strictLength && len !== total) throw new FixedWidthError(`レコード長が ${len} バイトです（${total} バイトのはず）`, undefined, lineNo);
  const out: Record<string, string | number> = {};
  let pos = 0;
  for (const f of layout) {
    let raw: string;
    try {
      raw = sliceBytes(line, pos, f.width, f.name);
    } catch (e) {
      throw new FixedWidthError((e as Error).message, f.name, lineNo);
    }
    pos += f.width;
    if (f.type === 'number') {
      const t = raw.trim();
      if (t === '') out[f.name] = 0;
      else if (!/^\d+$/.test(t)) throw new FixedWidthError(`数字ではありません（${f.name}: "${raw}"）`, f.name, lineNo);
      else out[f.name] = t.length > 15 ? t : Number(t); // 15 桁を超える数字（口座番号の連結など）は文字列のまま
    } else out[f.name] = f.align === 'right' ? raw.replace(/^ +/, '') : raw.replace(/ +$/, '');
  }
  return out;
}

const padBytes = (s: string, width: number, left: boolean, fill = ' ') => {
  const pad = fill.repeat(Math.max(0, width - byteLength(s)));
  return left ? pad + s : s + pad;
};

function cutBytes(s: string, width: number): string {
  let out = '';
  let n = 0;
  for (const ch of s) {
    if (n + charBytes(ch) > width) break;
    out += ch;
    n += charBytes(ch);
  }
  return out;
}

export function formatRecord(values: Record<string, unknown>, layout: Layout, { lineNo }: { lineNo?: number } = {}): string {
  return layout
    .map((f) => {
      const v = f.value ?? values[f.name];
      if (f.type === 'number') {
        const n = v === undefined || v === null || v === '' ? '0' : String(v);
        if (!/^\d+$/.test(n)) throw new FixedWidthError(`0 以上の整数ではありません（${f.name}: ${n}）`, f.name, lineNo);
        if (n.length > f.width) throw new FixedWidthError(`桁数が多すぎます（${f.name}: ${n.length} 桁 > ${f.width} 桁）`, f.name, lineNo);
        return n.padStart(f.width, '0');
      }
      let s = v === undefined || v === null ? '' : String(v);
      if (/[\r\n]/.test(s)) throw new FixedWidthError(`改行は入れられません（${f.name}）`, f.name, lineNo);
      if (byteLength(s) > f.width) {
        if (!f.truncate) throw new FixedWidthError(`長すぎます（${f.name}: ${byteLength(s)} バイト > ${f.width} バイト）`, f.name, lineNo);
        s = cutBytes(s, f.width);
      }
      return padBytes(s, f.width, f.align === 'right');
    })
    .join('');
}

/** 複数のレイアウト（ヘッダー・データ・トレーラーなど）を先頭の区分で選んで読む */
export function parseFile(text: string, pick: (line: string) => Layout | null, opts: { strictLength?: boolean } = {}): { layout: Layout; record: Record<string, string | number> }[] {
  return text
    .split(/\r?\n/)
    .map((line, i) => ({ line, i }))
    .filter(({ line }) => line !== '' && line !== '\u001a') // 末尾の空行と EOF 文字は読み飛ばす
    .map(({ line, i }) => {
      const layout = pick(line);
      if (!layout) throw new FixedWidthError(`レコードの種類が分かりません: "${line.slice(0, 1)}"`, undefined, i + 1);
      return { layout, record: parseRecord(line, layout, { lineNo: i + 1, ...opts }) };
    });
}

/** ASCII と半角カナ（JIS X 0201）だけの文字列を Shift_JIS の 1 バイト列にする。ほかの文字はエラー */
export function encodeSjisSingleByte(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 0x7f) out[i] = c;
    else if (c >= 0xff61 && c <= 0xff9f) out[i] = c - 0xff61 + 0xa1;
    else throw new FixedWidthError(`1 バイトで表せない文字です: "${s[i]}"`);
  }
  return out;
}

export function decodeSjisSingleByte(b: Uint8Array): string {
  let s = '';
  for (const x of b) {
    if (x <= 0x7f) s += String.fromCharCode(x);
    else if (x >= 0xa1 && x <= 0xdf) s += String.fromCharCode(x - 0xa1 + 0xff61);
    else throw new FixedWidthError(`1 バイト文字ではありません: 0x${x.toString(16)}`);
  }
  return s;
}
