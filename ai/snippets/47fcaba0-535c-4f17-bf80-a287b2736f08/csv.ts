/** CSV の読み書き（RFC 4180 準拠）。BOM・改行(CRLF/LF/CR)・引用符内の改行/カンマ・"" エスケープに対応。 */
export type ParseOptions = {
  delimiter?: string;
  header?: boolean;
  skipEmptyLines?: boolean;
  maxRows?: number;
  /** strict は不正な引用符を拒否し、literal は TSV 等で引用符を文字として扱う。 */
  quotes?: 'relaxed' | 'strict' | 'literal';
};

export function parseCsv(text: string, options: ParseOptions = {}): string[][] {
  const delim = options.delimiter ?? ',';
  if (delim.length !== 1 || delim === '"' || delim === '\n' || delim === '\r') throw new RangeError('invalid delimiter');
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closedQuote = false;
  let fieldStarted = false; // 引用符つきの空フィールド("")を空行と区別するため
  const endField = () => {
    row.push(field);
    field = '';
    fieldStarted = false;
    closedQuote = false;
  };
  const endRow = () => {
    const quotedEmpty = fieldStarted; // "" だけの行は空行ではなく、空文字の 1 列として残す
    endField();
    const empty = row.length === 1 && row[0] === '' && !quotedEmpty;
    if (!(empty && options.skipEmptyLines !== false)) rows.push(row);
    row = [];
    if (options.maxRows && rows.length > options.maxRows) throw new RangeError(`too many rows (> ${options.maxRows})`);
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') (field += '"'), i++;
        else {
          quoted = false;
          closedQuote = true;
        }
      } else field += c;
    } else if (c === '"' && !fieldStarted && options.quotes !== 'literal') {
      quoted = true;
      fieldStarted = true;
    } else if (c === delim) endField();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      endRow();
    } else {
      if (options.quotes === 'strict' && (closedQuote || c === '"')) throw new SyntaxError('invalid quoted field');
      field += c;
      fieldStarted = true;
    }
  }
  if (quoted) throw new SyntaxError('unterminated quoted field');
  if (field !== '' || fieldStarted || row.length > 0) endRow();
  return rows;
}

/** ヘッダー行つき CSV をオブジェクト配列へ。列数が合わない行は例外にして取り込み事故を防ぐ。 */
export function parseCsvObjects(text: string, options: Omit<ParseOptions, 'header'> = {}): Record<string, string>[] {
  const [head, ...rows] = parseCsv(text, options);
  if (!head) return [];
  const names = head.map((h) => h.trim());
  if (new Set(names).size !== names.length) throw new SyntaxError('duplicate header names');
  return rows.map((r, i) => {
    if (r.length !== names.length) throw new SyntaxError(`row ${i + 2}: expected ${names.length} columns but got ${r.length}`);
    return Object.fromEntries(names.map((n, j) => [n, r[j]!]));
  });
}

export type StringifyOptions = { delimiter?: string; eol?: '\r\n' | '\n'; bom?: boolean; guardFormulas?: boolean };
/** Excel で文字化けしないよう bom:true を既定にする。guardFormulas は =,+,-,@ 始まりのセルを無害化（CSV インジェクション対策）。 */
export function stringifyCsv(rows: readonly (readonly unknown[])[], o: StringifyOptions = {}): string {
  const delim = o.delimiter ?? ',';
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
    if ((o.guardFormulas ?? true) && /^[=+\-@\t\r]/.test(s) && !(typeof v === 'number')) s = `'${s}`;
    return /[",\r\n]/.test(s) || s.includes(delim) || s !== s.trim() ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = rows.map((r) => r.map(cell).join(delim)).join(o.eol ?? '\r\n');
  return (o.bom === false ? '' : '﻿') + body + (rows.length ? (o.eol ?? '\r\n') : '');
}

/** Shift_JIS（Windows 版 Excel の CSV）を読み込む。ブラウザ/Node（フル ICU）の TextDecoder を使用。 */
export const decodeShiftJis = (bytes: ArrayBuffer | Uint8Array) => new TextDecoder('shift_jis').decode(bytes);

let sjisTable: Map<string, number[]> | undefined;
// WHATWG の Shift_JIS（Windows-31J 相当）で表せない/別の字形になりやすい文字を、同じ意味の文字に寄せる
const SJIS_ALIASES: Record<string, string> = { '〜': '～', '−': '－', '—': '―', '¢': '￠', '£': '￡', '¬': '￢', '‖': '∥' };
function buildSjisTable(): Map<string, number[]> {
  const dec = new TextDecoder('shift_jis');
  const m = new Map<string, number[]>();
  for (const b of [0x09, 0x0a, 0x0d, ...Array.from({ length: 0x7f - 0x20 }, (_, i) => 0x20 + i)]) m.set(String.fromCharCode(b), [b]);
  for (let b = 0xa1; b <= 0xdf; b++) m.set(dec.decode(Uint8Array.of(b)), [b]); // 半角カナ
  for (let hi = 0x81; hi <= 0xfc; hi++) {
    if (hi > 0x9f && hi < 0xe0) continue;
    for (let lo = 0x40; lo <= 0xfc; lo++) {
      if (lo === 0x7f) continue;
      const s = dec.decode(Uint8Array.of(hi, lo));
      if ([...s].length === 1 && s !== '�' && !m.has(s)) m.set(s, [hi, lo]); // 重複する字形は最初（JIS 第1・第2水準側）を採用
    }
  }
  return m;
}
/**
 * UTF-16 の文字列を Shift_JIS のバイト列にする（給与ソフト・会計ソフトの CSV 取り込み用）。Node.js（フル ICU）向け。
 * 表せない文字は onUnmappable='throw'（既定）で例外、'replace' で「?」に置き換える。
 */
export function encodeShiftJis(text: string, o: { onUnmappable?: 'throw' | 'replace' } = {}): Uint8Array {
  const table = (sjisTable ??= buildSjisTable());
  const out: number[] = [];
  for (const ch of text.normalize('NFC')) {
    const bytes = table.get(ch) ?? table.get(SJIS_ALIASES[ch] ?? '');
    if (bytes) out.push(...bytes);
    else if (o.onUnmappable === 'replace') out.push(0x3f);
    else throw new RangeError(`Shift_JIS で表せない文字です: ${ch} (U+${ch.codePointAt(0)!.toString(16).toUpperCase()})`);
  }
  return Uint8Array.from(out);
}

/**
 * バイト列の文字コードを判定して文字列にする。BOM 付き UTF-8 / UTF-16、BOM なし UTF-8、それ以外は Shift_JIS（Windows 版 Excel の CSV）とみなす。
 * 判定は「UTF-8 として厳密に読めるか」で行う（Shift_JIS のバイト列は、ほぼ必ず UTF-8 として不正になる）。ASCII だけの短い入力は UTF-8 と判定する。
 */
export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: 'utf-8' | 'utf-16le' | 'utf-16be' | 'shift_jis' } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' };
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('shift_jis').decode(bytes), encoding: 'shift_jis' };
  }
}
