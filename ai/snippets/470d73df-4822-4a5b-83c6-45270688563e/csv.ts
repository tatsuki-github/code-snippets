/** CSV の読み書き（RFC 4180 準拠）。BOM・改行(CRLF/LF/CR)・引用符内の改行/カンマ・"" エスケープに対応。 */
export type ParseOptions = { delimiter?: string; header?: boolean; skipEmptyLines?: boolean; maxRows?: number };

export function parseCsv(text: string, options: ParseOptions = {}): string[][] {
  const delim = options.delimiter ?? ',';
  if (delim.length !== 1 || delim === '"' || delim === '\n' || delim === '\r') throw new RangeError('invalid delimiter');
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let fieldStarted = false; // 引用符つきの空フィールド("")を空行と区別するため
  const endField = () => {
    row.push(field);
    field = '';
    fieldStarted = false;
  };
  const endRow = () => {
    endField();
    const empty = row.length === 1 && row[0] === '';
    if (!(empty && options.skipEmptyLines !== false)) rows.push(row);
    row = [];
    if (options.maxRows && rows.length > options.maxRows) throw new RangeError(`too many rows (> ${options.maxRows})`);
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') (field += '"'), i++;
        else quoted = false;
      } else field += c;
    } else if (c === '"' && !fieldStarted) {
      quoted = true;
      fieldStarted = true;
    } else if (c === delim) endField();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      endRow();
    } else {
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
