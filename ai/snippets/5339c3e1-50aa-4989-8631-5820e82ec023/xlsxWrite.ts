/**
 * Excel（.xlsx）の書き出し。外部ライブラリなしで、複数シート・見出し行（太字・固定）・列幅・数値/金額/日付の書式を持つファイルを作る。
 * 帳票・一覧のダウンロード用。Web 標準 API だけで動く（Node / Workers / Deno / ブラウザ）。同じ入力からは同じバイト列になる。
 * 文字列は常に文字列セルとして書くので、"=1+1" や "0012" がそのまま表示される（数式として実行されない・先頭の 0 が落ちない）。
 * 数式・結合セル・罫線・色・画像・グラフは扱わない。無圧縮の ZIP なので、ファイルは CSV の数倍の大きさになる。
 */
export type CellFormat = 'general' | 'integer' | 'decimal2' | 'yen' | 'percent' | 'date' | 'datetime' | 'text';
export type CellValue = string | number | boolean | Date | null | undefined;
export type CellInput = CellValue | { value: CellValue; format?: CellFormat; bold?: boolean };
export type SheetInput = {
  name: string;
  rows: readonly (readonly CellInput[])[];
  /** 1 行目を見出しにする（太字・スクロール時に固定・オートフィルター）。既定は true。 */
  header?: boolean;
  /** 列幅（半角文字数の目安）。省略した列は内容から決める（8〜60）。 */
  columnWidths?: readonly (number | undefined)[];
};
export type XlsxWriteOptions = {
  /** Date を Excel の日時（タイムゾーンなし）へ直すときの UTC からのずれ（分）。既定は 540（日本時間）。 */
  utcOffsetMinutes?: number;
};
export class XlsxWriteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XlsxWriteError';
  }
}

const MAX_ROWS = 1_048_576, MAX_COLS = 16_384, MAX_TEXT = 32_767;
const FORMATS: CellFormat[] = ['general', 'integer', 'decimal2', 'yen', 'percent', 'date', 'datetime', 'text'];
// numFmtId: 3 = #,##0 / 4 = #,##0.00 / 10 = 0.00% / 49 = @（組み込み）。164 以降は独自。
const NUM_FMT: Record<CellFormat, number> = { general: 0, integer: 3, decimal2: 4, yen: 164, percent: 10, date: 165, datetime: 166, text: 49 };
/** 書式と太字の組から cellXfs の番号を決める（前半 8 個が通常、後半 8 個が太字）。 */
const styleId = (format: CellFormat, bold: boolean) => FORMATS.indexOf(format) + (bold ? FORMATS.length : 0);

// XML 1.0 で使えない制御文字と、対になっていないサロゲートを除く（Excel が「ファイルが壊れています」と表示するのを防ぐ）
const cleanText = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '');
const escapeXml = (s: string) => cleanText(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 始まりの列番号を A, B, …, Z, AA, … にする。 */
export function columnName(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_COLS) throw new XlsxWriteError(`列番号が範囲外です: ${index}`);
  let n = index + 1, s = '';
  while (n > 0) { s = String.fromCharCode(65 + ((n - 1) % 26)) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/** 'YYYY-MM-DD' または 'YYYY-MM-DDTHH:MM[:SS]'（タイムゾーンなし）を Excel のシリアル値にする。実在しない日付は例外。 */
export function isoToSerial(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(iso);
  if (!m) throw new XlsxWriteError(`日付の形式が不正です: ${iso}`);
  const [y, mo, d, h, mi, s] = [m[1], m[2], m[3], m[4] ?? '0', m[5] ?? '0', m[6] ?? '0'].map(Number) as [number, number, number, number, number, number];
  const ms = Date.UTC(y, mo - 1, d, h, mi, s);
  const check = new Date(ms);
  if (y < 1900 || check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) throw new XlsxWriteError(`実在しない日付、または 1900 年より前の日付です: ${iso}`);
  const days = (ms - Date.UTC(1899, 11, 30)) / 86_400_000;
  // 1900 年システムには存在しない 1900-02-29 があるので、1900-03-01 より前は 1 日ずれる
  return days < 61 ? days - 1 : days;
}

type Resolved = { kind: 'empty' } | { kind: 'text'; text: string; style: number } | { kind: 'number'; value: number; style: number } | { kind: 'bool'; value: boolean; style: number };

function resolveCell(input: CellInput, headerBold: boolean, offset: number, where: string): Resolved {
  const wrapped = typeof input === 'object' && input !== null && !(input instanceof Date);
  const value = wrapped ? input.value : input;
  const format = wrapped ? input.format : undefined;
  const bold = headerBold || (wrapped && input.bold === true);
  if (format !== undefined && !FORMATS.includes(format)) throw new XlsxWriteError(`${where}: 未対応の書式です: ${String(format)}`);
  if (value === null || value === undefined) return { kind: 'empty' };
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new XlsxWriteError(`${where}: 無効な Date です`);
    const local = new Date(value.getTime() + offset * 60_000).toISOString().slice(0, 19);
    const f = format ?? 'datetime';
    return { kind: 'number', value: isoToSerial(f === 'date' ? local.slice(0, 10) : local), style: styleId(f, bold) };
  }
  if (typeof value === 'boolean') return { kind: 'bool', value, style: styleId('general', bold) };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new XlsxWriteError(`${where}: 数値が有限ではありません（NaN / Infinity）`);
    return { kind: 'number', value, style: styleId(format ?? 'general', bold) };
  }
  if (typeof value !== 'string') throw new XlsxWriteError(`${where}: 未対応の値です（${typeof value}）`);
  if (format === 'date' || format === 'datetime') return { kind: 'number', value: isoToSerial(value), style: styleId(format, bold) };
  if (format && format !== 'text' && format !== 'general') throw new XlsxWriteError(`${where}: 書式 ${format} には数値を渡してください`);
  if (value.length > MAX_TEXT) throw new XlsxWriteError(`${where}: 文字列が長すぎます（上限 ${MAX_TEXT} 文字）`);
  return { kind: 'text', text: value, style: styleId(format ?? 'general', bold) };
}

/** 表示幅の目安（全角は 2、半角は 1）。 */
const displayWidth = (s: string) => { let w = 0; for (const ch of s) w += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(ch) ? 2 : 1; return w; };
const shownText = (c: Resolved) => (c.kind === 'text' ? c.text.split('\n').reduce((a, l) => (displayWidth(l) > displayWidth(a) ? l : a), '') : c.kind === 'number' ? (c.style % FORMATS.length === FORMATS.indexOf('date') ? '2000-01-01' : c.style % FORMATS.length === FORMATS.indexOf('datetime') ? '2000-01-01 00:00' : c.value.toLocaleString('en-US')) : c.kind === 'bool' ? 'FALSE' : '');

function sheetXml(sheet: SheetInput, offset: number): string {
  const header = sheet.header !== false && sheet.rows.length > 0;
  if (sheet.rows.length > MAX_ROWS) throw new XlsxWriteError(`「${sheet.name}」: 行数が多すぎます（上限 ${MAX_ROWS} 行）`);
  const widths: number[] = [];
  let maxCols = 0;
  const rowsXml: string[] = [];
  sheet.rows.forEach((row, r) => {
    if (!Array.isArray(row)) throw new XlsxWriteError(`「${sheet.name}」${r + 1} 行目: 行は配列で渡してください`);
    if (row.length > MAX_COLS) throw new XlsxWriteError(`「${sheet.name}」${r + 1} 行目: 列数が多すぎます（上限 ${MAX_COLS} 列）`);
    maxCols = Math.max(maxCols, row.length);
    const cells: string[] = [];
    row.forEach((input, c) => {
      const ref = columnName(c) + (r + 1);
      const cell = resolveCell(input, header && r === 0, offset, `「${sheet.name}」${ref}`);
      if (cell.kind === 'empty') return;
      widths[c] = Math.max(widths[c] ?? 0, displayWidth(shownText(cell)));
      const s = cell.style ? ` s="${cell.style}"` : '';
      if (cell.kind === 'text') cells.push(`<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${escapeXml(cell.text)}</t></is></c>`);
      else if (cell.kind === 'bool') cells.push(`<c r="${ref}"${s} t="b"><v>${cell.value ? 1 : 0}</v></c>`);
      else cells.push(`<c r="${ref}"${s}><v>${cell.value}</v></c>`);
    });
    rowsXml.push(cells.length ? `<row r="${r + 1}">${cells.join('')}</row>` : `<row r="${r + 1}"/>`);
  });
  const cols = Array.from({ length: maxCols }, (_, c) => {
    const given = sheet.columnWidths?.[c];
    if (given !== undefined && (!Number.isFinite(given) || given <= 0 || given > 255)) throw new XlsxWriteError(`「${sheet.name}」: 列幅は 0 より大きく 255 以下で指定してください`);
    const width = given ?? Math.min(60, Math.max(8, (widths[c] ?? 0) + 2));
    return `<col min="${c + 1}" max="${c + 1}" width="${width}" customWidth="1"/>`;
  });
  const lastRef = maxCols ? `${columnName(maxCols - 1)}${sheet.rows.length}` : 'A1';
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<dimension ref="A1${maxCols ? `:${lastRef}` : ''}"/>`,
    header ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '<sheetViews><sheetView workbookViewId="0"/></sheetViews>',
    cols.length ? `<cols>${cols.join('')}</cols>` : '',
    `<sheetData>${rowsXml.join('')}</sheetData>`,
    header && maxCols ? `<autoFilter ref="A1:${lastRef}"/>` : '',
    '</worksheet>',
  ].join('');
}

function stylesXml(): string {
  const xf = (bold: boolean) => FORMATS.map((f) => `<xf numFmtId="${NUM_FMT[f]}" fontId="${bold ? 1 : 0}" fillId="0" borderId="0" xfId="0"${NUM_FMT[f] ? ' applyNumberFormat="1"' : ''}${bold ? ' applyFont="1"' : ''}/>`).join('');
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;¥&quot;#,##0;[Red]&quot;¥&quot;-#,##0"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/><numFmt numFmtId="166" formatCode="yyyy\\-mm\\-dd\\ hh:mm"/></numFmts>',
    '<fonts count="2"><font><sz val="11"/><name val="Yu Gothic"/></font><font><b/><sz val="11"/><name val="Yu Gothic"/></font></fonts>',
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>',
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
    `<cellXfs count="${FORMATS.length * 2}">${xf(false)}${xf(true)}</cellXfs>`,
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>',
    '</styleSheet>',
  ].join('');
}

// ---- ZIP（無圧縮。時刻は固定して、同じ入力から同じバイト列にする）
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zipStore(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const enc = new TextEncoder();
  const entries = files.map((f) => ({ name: enc.encode(f.name), data: f.data, crc: crc32(f.data) }));
  const localSize = entries.reduce((a, e) => a + 30 + e.name.length + e.data.length, 0);
  const centralSize = entries.reduce((a, e) => a + 46 + e.name.length, 0);
  if (localSize + centralSize + 22 > 0xffffffff || entries.length > 0xffff) throw new XlsxWriteError('ファイルが大きすぎます（4GB 未満・65535 シート未満）');
  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let p = 0;
  const offsets: number[] = [];
  const DOS_DATE = 0x0021; // 1980-01-01
  for (const e of entries) {
    offsets.push(p);
    view.setUint32(p, 0x04034b50, true); view.setUint16(p + 4, 20, true); view.setUint16(p + 6, 0x0800, true); view.setUint16(p + 8, 0, true);
    view.setUint16(p + 10, 0, true); view.setUint16(p + 12, DOS_DATE, true); view.setUint32(p + 14, e.crc, true);
    view.setUint32(p + 18, e.data.length, true); view.setUint32(p + 22, e.data.length, true); view.setUint16(p + 26, e.name.length, true); view.setUint16(p + 28, 0, true);
    out.set(e.name, p + 30); out.set(e.data, p + 30 + e.name.length);
    p += 30 + e.name.length + e.data.length;
  }
  const centralStart = p;
  entries.forEach((e, i) => {
    view.setUint32(p, 0x02014b50, true); view.setUint16(p + 4, 20, true); view.setUint16(p + 6, 20, true); view.setUint16(p + 8, 0x0800, true);
    view.setUint16(p + 10, 0, true); view.setUint16(p + 12, 0, true); view.setUint16(p + 14, DOS_DATE, true); view.setUint32(p + 16, e.crc, true);
    view.setUint32(p + 20, e.data.length, true); view.setUint32(p + 24, e.data.length, true); view.setUint16(p + 28, e.name.length, true);
    view.setUint32(p + 42, offsets[i]!, true);
    out.set(e.name, p + 46);
    p += 46 + e.name.length;
  });
  view.setUint32(p, 0x06054b50, true); view.setUint16(p + 8, entries.length, true); view.setUint16(p + 10, entries.length, true);
  view.setUint32(p + 12, p - centralStart, true); view.setUint32(p + 16, centralStart, true);
  return out;
}

function checkSheetNames(sheets: readonly SheetInput[]) {
  if (!sheets.length) throw new XlsxWriteError('シートを 1 つ以上渡してください');
  const seen = new Set<string>();
  for (const s of sheets) {
    const name = s.name;
    if (typeof name !== 'string' || !name.trim()) throw new XlsxWriteError('シート名が空です');
    if ([...name].length > 31) throw new XlsxWriteError(`シート名は 31 文字以内にしてください: ${name}`);
    if (/[\[\]:*?/\\]/.test(name) || name.startsWith("'") || name.endsWith("'") || cleanText(name) !== name) throw new XlsxWriteError(`シート名に使えない文字が含まれています（[ ] : * ? / \\ と前後の '）: ${name}`);
    const key = name.toLowerCase();
    if (seen.has(key)) throw new XlsxWriteError(`シート名が重複しています（大文字小文字は区別されません）: ${name}`);
    seen.add(key);
  }
}

/** シートの配列から .xlsx のバイト列を作る。 */
export function writeXlsx(sheets: readonly SheetInput[], options: XlsxWriteOptions = {}): Uint8Array {
  checkSheetNames(sheets);
  const offset = options.utcOffsetMinutes ?? 540;
  if (!Number.isInteger(offset) || Math.abs(offset) > 14 * 60) throw new XlsxWriteError('utcOffsetMinutes は -840〜840 の整数で指定してください');
  const enc = new TextEncoder();
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files = [
    { name: '[Content_Types].xml', text: `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', text: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', text: `${head}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', text: `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', text: stylesXml() },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, text: sheetXml(s, offset) })),
  ];
  return zipStore(files.map((f) => ({ name: f.name, data: enc.encode(f.text) })));
}

/** オブジェクトの配列を、見出し付きのシートにする。columns で列の順序・見出し・書式を決める。 */
export function objectsToSheet<T extends Record<string, unknown>>(name: string, items: readonly T[], columns: readonly { key: keyof T & string; label?: string; format?: CellFormat; width?: number }[]): SheetInput {
  if (!columns.length) throw new XlsxWriteError('columns を 1 つ以上指定してください');
  return {
    name,
    header: true,
    columnWidths: columns.map((c) => c.width),
    rows: [columns.map((c) => c.label ?? c.key), ...items.map((item) => columns.map((c) => ({ value: item[c.key] as CellValue, format: c.format })))],
  };
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
