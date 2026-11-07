import { inflateRawSync } from 'node:zlib';

/**
 * Excel（.xlsx）の読み取り。外部ライブラリなしで、シートごとの行列（文字列・数値・真偽値・日付）を取り出す。
 * 業務システムの「今は Excel で管理している」データの取り込み用。書式・数式の再計算・マクロ・画像は扱わない（数式セルは保存済みの計算結果を読む）。
 * 信頼できないファイルを想定し、展開後サイズ・圧縮率・行数・列数に上限がある（ZIP 爆弾対策）。Node.js 向け（node:zlib）。
 */
export type Cell = string | number | boolean | null;
export type Sheet = { name: string; rows: Cell[][] };
export type XlsxOptions = {
  /** 日付書式のセルの扱い。'iso'（既定）は 'YYYY-MM-DD'（時刻があれば 'YYYY-MM-DDTHH:MM:SS'）、'serial' は Excel のシリアル値のまま。 */
  dates?: 'iso' | 'serial';
  maxUncompressedBytes?: number;
  maxRows?: number;
  maxCols?: number;
};
export class XlsxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'XlsxError';
  }
}

// ---- ZIP（中央ディレクトリを読む。暗号化・ZIP64・複数ディスクは非対応）
function readZip(buf: Uint8Array, maxBytes: number): Map<string, () => Buffer> {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i--) if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new XlsxError('xlsx ファイルではありません（ZIP の終端が見つかりません）');
  const count = b.readUInt16LE(eocd + 10);
  let p = b.readUInt32LE(eocd + 16);
  const files = new Map<string, () => Buffer>();
  let total = 0;
  for (let n = 0; n < count; n++) {
    if (p + 46 > b.length || b.readUInt32LE(p) !== 0x02014b50) throw new XlsxError('ZIP の中央ディレクトリが壊れています');
    const flags = b.readUInt16LE(p + 8), method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), usize = b.readUInt32LE(p + 24);
    const nlen = b.readUInt16LE(p + 28), elen = b.readUInt16LE(p + 30), clen = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + elen + clen;
    if (flags & 1) throw new XlsxError('パスワード付きのファイルは読めません');
    if (name.endsWith('/')) continue;
    total += usize;
    if (total > maxBytes || (csize > 0 && usize / csize > 200 && usize > 1_000_000)) throw new XlsxError('ファイルが大きすぎるか、圧縮率が異常です');
    files.set(name, () => {
      if (off + 30 > b.length || b.readUInt32LE(off) !== 0x04034b50) throw new XlsxError('ZIP のローカルヘッダーが壊れています');
      const start = off + 30 + b.readUInt16LE(off + 26) + b.readUInt16LE(off + 28);
      const raw = b.subarray(start, start + csize);
      if (method === 0) return Buffer.from(raw);
      if (method !== 8) throw new XlsxError(`未対応の圧縮方式です (${method})`);
      return inflateRawSync(raw, { maxOutputLength: Math.min(maxBytes, usize + 1024) });
    });
  }
  return files;
}

// ---- XML（必要な範囲だけの簡易読み取り）
const decodeEntities = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_m, e: string) => {
  if (e[0] === '#') { const cp = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''; }
  return ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" } as Record<string, string>)[e.toLowerCase()]!;
});
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
// 正規表現は閉じタグを探すとき、次の開始タグを越えない（閉じていないタグを大量に並べた悪意あるファイルで、全体を何度も走査する二乗時間にならないように）
/** <t>…</t> の本文をすべて連結する（リッチテキストの <r> 分割・ふりがな <rPh> は除く）。 */
const textOf = (xml: string) => decodeEntities([...xml.replace(/<rPh\b(?:(?!<\/rPh>|<rPh\b)[\s\S])*<\/rPh>/g, '').matchAll(/<t\b[^>]*>((?:(?!<\/t>|<t\b)[\s\S])*)<\/t>/g)].map((m) => m[1]).join(''));

const colIndex = (ref: string) => { let n = 0; for (const ch of /^[A-Z]+/.exec(ref)?.[0] ?? '') n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

const BUILTIN_DATE_FMT = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
function dateStyles(styles: string | undefined): Set<number> {
  const out = new Set<number>();
  if (!styles) return out;
  const custom = new Map<number, string>();
  for (const m of styles.matchAll(/<numFmt\b[^>]*>/g)) custom.set(Number(attr(m[0], 'numFmtId')), attr(m[0], 'formatCode') ?? '');
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] ?? '';
  [...xfs.matchAll(/<xf\b[^>]*?(?:\/>|>)/g)].forEach((m, i) => {
    const id = Number(attr(m[0], 'numFmtId') ?? 0);
    const code = custom.get(id)?.replace(/"[^"]*"|\[[^\]]*\]|\\./g, '') ?? '';
    if (BUILTIN_DATE_FMT.has(id) || (custom.has(id) && /[ymdhs]/i.test(code) && !/^[#0?,.%E+-\s]*$/.test(code))) out.add(i);
  });
  return out;
}
function serialToIso(v: number, date1904: boolean): string {
  // 1900 年システムは存在しない 1900-02-29 があるため、61 以上は 1 日ずらす
  const total = Math.round(v * 86_400); // 秒に丸めてから日付と時刻に分ける（0.99999999 が 24:00:00 にならないように）
  const days = Math.floor(total / 86_400), secs = total - days * 86_400;
  const ms = Date.UTC(date1904 ? 1904 : 1899, date1904 ? 0 : 11, date1904 ? 1 : 30) + (date1904 ? days : days < 61 ? days + 1 : days) * 86_400_000;
  const d = new Date(ms);
  const date = d.toISOString().slice(0, 10);
  if (secs === 0) return date;
  const [h, m, s] = [Math.floor(secs / 3600), Math.floor((secs % 3600) / 60), secs % 60].map((x) => String(x).padStart(2, '0'));
  return `${date}T${h}:${m}:${s}`;
}

export function readXlsx(bytes: Uint8Array, o: XlsxOptions = {}): Sheet[] {
  const maxBytes = o.maxUncompressedBytes ?? 60_000_000, maxRows = o.maxRows ?? 200_000, maxCols = o.maxCols ?? 1_000;
  const zip = readZip(bytes, maxBytes);
  const get = (name: string) => zip.get(name)?.().toString('utf8');
  const wb = get('xl/workbook.xml');
  if (!wb) throw new XlsxError('xlsx ファイルではありません（workbook.xml がありません）');
  const rels = new Map([...(get('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<Relationship\b[^>]*>/g)].map((m) => [attr(m[0], 'Id')!, attr(m[0], 'Target')!]));
  const shared = [...(get('xl/sharedStrings.xml') ?? '').matchAll(/<si\b[^>]*>((?:(?!<\/si>|<si\b)[\s\S])*)<\/si>/g)].map((m) => textOf(m[1]!));
  const isDate = dateStyles(get('xl/styles.xml'));
  const date1904 = /<workbookPr\b[^>]*date1904="(?:1|true)"/.test(wb);
  const sheets: Sheet[] = [];
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const target = rels.get(attr(m[0], 'r:id') ?? '');
    const path = target ? (target.startsWith('/') ? target.slice(1) : `xl/${target}`) : '';
    const xml = path ? get(path) : undefined;
    if (xml === undefined) continue;
    const rows: Cell[][] = [];
    let lastRow = -1;
    for (const rm of xml.matchAll(/<row\b([^>]*?)(?:\/>|>((?:(?!<\/row>|<row\b)[\s\S])*)<\/row>)/g)) {
      const r = (Number(attr(rm[1]!, 'r')) || lastRow + 2) - 1;
      lastRow = r;
      if (r >= maxRows) throw new XlsxError(`行数が多すぎます（上限 ${maxRows} 行）`);
      const row: Cell[] = [];
      let lastCol = -1;
      for (const cm of (rm[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>((?:(?!<\/c>|<c\b)[\s\S])*)<\/c>)/g)) {
        const tag = cm[1]!, body = cm[2] ?? '';
        const ref = attr(tag, 'r');
        const c = ref ? colIndex(ref) : lastCol + 1;
        lastCol = c;
        if (c >= maxCols) throw new XlsxError(`列数が多すぎます（上限 ${maxCols} 列）`);
        const t = attr(tag, 't') ?? 'n';
        const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1];
        let cell: Cell = null;
        if (t === 's') cell = v === undefined ? null : (shared[Number(v)] ?? null);
        else if (t === 'inlineStr') cell = textOf(body);
        else if (t === 'str') cell = v === undefined ? null : decodeEntities(v);
        else if (t === 'b') cell = v === '1';
        else if (t === 'e') cell = null; // #N/A などのエラー値
        else if (v !== undefined && v !== '') {
          const n = Number(v);
          cell = Number.isFinite(n) ? (o.dates !== 'serial' && isDate.has(Number(attr(tag, 's') ?? 0)) ? serialToIso(n, date1904) : n) : null;
        }
        row[c] = cell;
      }
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = null; // 飛ばされた列を埋める
      rows[r] = row;
    }
    for (let i = 0; i < rows.length; i++) if (rows[i] === undefined) rows[i] = []; // 空行
    sheets.push({ name: decodeEntities(attr(m[0], 'name') ?? ''), rows });
  }
  return sheets;
}

/** 先頭行を見出しとして、{ 見出し: 値 }[] にする（見出しの前後の空白を除去、空行は読み飛ばす）。 */
export function sheetToObjects(sheet: Sheet, o: { headerRow?: number } = {}): Record<string, Cell>[] {
  const h = (sheet.rows[o.headerRow ?? 0] ?? []).map((x) => (x === null ? '' : String(x).trim()));
  return sheet.rows.slice((o.headerRow ?? 0) + 1).filter((r) => r.some((c) => c !== null && c !== '')).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] ?? null]).filter(([k]) => k)));
}
