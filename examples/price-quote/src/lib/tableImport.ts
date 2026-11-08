import { decodeCsvBytes, parseCsvObjects } from './csv';
import { readXlsx, sheetToObjects, XlsxError, type Cell } from './xlsxRead';
import { parseJpDate } from './wareki';

/**
 * 利用者・商品・実績などの「Excel / CSV 一括取り込み」の下ごしらえ。
 * ファイルの種類と文字コードを自動判定して {見出し: 値}[] にし、見出しの表記ゆれ（全角・空白・別名）を吸収し、
 * 日付・先頭の 0 が落ちた番号を補正する。検証は行ごとに集めて、1 行もエラーがなければ全件登録する（all-or-nothing）運用を想定。
 * 認証・サイズ上限・保存は呼び出し側（HTTP ハンドラー）で行う。Node.js 向け（xlsx の展開に node:zlib）。
 */
export { type Cell } from './xlsxRead';
export class TableImportError extends Error {
  constructor(message: string, public readonly code: 'empty_file' | 'invalid_file') {
    super(message);
    this.name = 'TableImportError';
  }
}

/** ファイルのバイト列を行の配列にする。先頭が PK（ZIP）なら xlsx の最初のシート、それ以外は CSV（UTF-8 / Shift_JIS / UTF-16 を自動判定）。1 行目が見出し。 */
export function readTable(bytes: Uint8Array, o: { maxRows?: number } = {}): Record<string, Cell>[] {
  if (bytes.length === 0) throw new TableImportError('ファイルが空です', 'empty_file');
  try {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
      const sheet = readXlsx(bytes, { maxRows: (o.maxRows ?? 50_000) + 1 })[0];
      if (!sheet) throw new TableImportError('シートが見つかりません', 'empty_file');
      return sheetToObjects(sheet);
    }
    return parseCsvObjects(decodeCsvBytes(bytes).text, { maxRows: o.maxRows ?? 50_000 });
  } catch (e) {
    if (e instanceof TableImportError) throw e;
    if (e instanceof XlsxError || e instanceof SyntaxError || e instanceof RangeError) throw new TableImportError(`ファイルを読み取れません: ${e.message}`, 'invalid_file');
    throw e;
  }
}

const normHeader = (s: string) => s.normalize('NFKC').replace(/[\s_　]/g, '').toLowerCase();
/** 別名のどれかに一致する見出しの値を返す（全角半角・大文字小文字・空白・アンダースコアの違いは無視）。同じ別名に複数の列が当たる場合は最初の列。 */
export function pick(row: Record<string, Cell>, aliases: readonly string[]): Cell {
  const want = aliases.map(normHeader);
  for (const [k, v] of Object.entries(row)) if (want.includes(normHeader(k))) return v;
  return null;
}
/** セルを文字列に（前後の空白だけ除く）。氏名などは表記を変えない（NFKC にすると「（」「㈱」が書き換わる）。 */
export const text = (c: Cell): string => (c === null ? '' : String(c)).trim();
/** 番号・コード・数値用: 全角を半角にそろえる（NFKC）。 */
export const ascii = (c: Cell): string => text(c).normalize('NFKC');
/** 日付セル（Excel の日付 / 和暦 / 西暦の表記ゆれ）を 'YYYY-MM-DD' に。空は null、読めなければ例外ではなく undefined。 */
export function dateCell(c: Cell): string | null | undefined {
  const s = ascii(c);
  if (!s) return null;
  try { return parseJpDate(s); } catch { return undefined; }
}
/**
 * 金額のセル（Excel の数値 / "¥12,800" / "12800円" / 全角 / "△500"・"▲500"・"(500)" の負数）を円の整数にする。空は null、読めない・小数が付く値は undefined。
 * 数値セルに小数があるときも undefined（円未満を黙って切り捨てない）。
 */
export function yenCell(c: Cell): number | null | undefined {
  if (typeof c === 'number') return Number.isSafeInteger(c) ? c : undefined;
  const raw = ascii(c);
  if (!raw) return null;
  const neg = /^[△▲]/.test(raw) || /^\(.*\)$/.test(raw) || raw.startsWith('-') || raw.startsWith('\u2212');
  const digits = raw.replace(/^[△▲\-\u2212]/, '').replace(/^\((.*)\)$/, '$1').replace(/[¥￥円\s]/g, '');
  if (!/^\d{1,3}(,\d{3})*$|^\d+$/.test(digits)) return undefined;
  const n = Number(digits.replace(/,/g, ''));
  return Number.isSafeInteger(n) ? (neg ? -n : n) : undefined;
}

/**
 * 固定桁の番号（受給者証番号・郵便番号・社員番号など）。Excel が数値として保存して先頭の 0 が落ちている場合は桁数まで補い padded:true を返す
 * （呼び出し側で警告を出す）。文字列のセルは補わない。ハイフン・空白は除く。
 */
export function digitsCell(c: Cell, length: number): { value: string; padded: boolean } {
  const s = ascii(c).replace(/[\s-]/g, '');
  if (typeof c === 'number' && /^\d+$/.test(s) && s.length < length) return { value: s.padStart(length, '0'), padded: true };
  return { value: s, padded: false };
}

/** 行ごとのエラー・警告を集める。row は Excel の行番号（見出しが 1 行目なので、データの i 番目は i + 2）。 */
export function createRowIssues(limit = 50) {
  const errors: { row: number; message: string }[] = [];
  const warnings: { row: number; message: string }[] = [];
  return {
    error: (row: number, message: string) => void errors.push({ row, message }),
    warn: (row: number, message: string) => void warnings.push({ row, message }),
    get hasErrors() { return errors.length > 0; },
    get errorCount() { return errors.length; },
    /** 画面に返す分（上限つき）。 */
    errors: () => errors.slice(0, limit),
    warnings: () => warnings.slice(0, limit),
  };
}
