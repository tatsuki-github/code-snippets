/**
 * 巨大な CSV をストリームで読み書きする（メモリは 1 行ぶん。数 GB のファイルでも一定）。
 * - 読み取り: RFC 4180（引用符・引用符の中の改行・"" のエスケープ・CRLF / LF / CR・BOM）。チャンクの切れ目がどこでも同じ結果になる。
 *   エンコーディング（UTF-8 / Shift_JIS など）の変換、見出し行（オブジェクトで受け取る）、行の長さのゆれ、フィールドの大きさの上限、エラーの行番号つき。
 * - 書き出し: 引用が必要なときだけ引用し、Excel で数式として実行される危険な値（= + - @ で始まる文字列）を無効化できる。BOM つき UTF-8・CRLF にも対応。
 * - 集計（aggregateRows）: 列ごとの件数・合計・最小・最大・平均を、グループごとに 1 回の走査で求める（メモリはグループの数だけ）。
 * - JSON ⇄ CSV: オブジェクトの配列を平らにして CSV へ、見出しつきの行をオブジェクトへ。
 * 引用符の使い方が壊れた CSV は、既定では寛容に読み（引用符のない欄の途中の " は文字として扱う）、strict: true で厳密に検査する。
 */
import { createReadStream } from 'node:fs';

export class CsvStreamError extends Error {
  constructor(message: string, readonly line: number) {
    super(`${message}（${line} 行目）`);
    this.name = 'CsvStreamError';
  }
}
export type CsvStreamOptions = {
  /** 1 文字。既定 ','（TSV は '\t'）。 */
  delimiter?: string;
  quote?: string;
  /** true: 1 行目を見出しにして、行をオブジェクトで返す。配列: その名前を見出しにする（1 行目もデータ）。false: 配列で返す。既定 false。 */
  header?: boolean | readonly string[];
  /** 入力がバイト列のときの文字コード。既定 utf-8（BOM は除く）。'shift_jis'・'utf-16le' など TextDecoder が対応するもの。 */
  encoding?: string;
  /** 1 つの欄の最大の文字数（既定 1,000,000）。閉じていない引用符でメモリを使い切らないため。 */
  maxFieldLength?: number;
  /** 1 行の最大の欄数（既定 10,000）。 */
  maxFields?: number;
  /** 見出しと欄数が違う行: error（既定）・pad（足りない欄を空にし、多い欄は捨てる）・keep（そのまま）。 */
  ragged?: 'error' | 'pad' | 'keep';
  /** 空行を飛ばす（既定 true）。 */
  skipEmptyLines?: boolean;
  /** 欄の前後の空白を除く（引用符の中は除かない）。 */
  trim?: boolean;
  /** 引用符の使い方が不正なら例外にする（既定 false = 寛容）。 */
  strict?: boolean;
};
export type CsvRow<T> = { /** この行が始まる行番号（1 から。引用符の中の改行は数える）。 */ line: number; row: T };

type Source = AsyncIterable<string | Uint8Array> | Iterable<string | Uint8Array>;
async function* textChunks(source: Source, encoding: string): AsyncGenerator<string> {
  const decoder = new TextDecoder(encoding, { fatal: false, ignoreBOM: false });
  let first = true;
  for await (const chunk of source as AsyncIterable<string | Uint8Array>) {
    let text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, { stream: true }); // 多バイト文字がチャンクの切れ目で壊れない
    if (first && text) {
      text = text.replace(/^\uFEFF/, '');
      first = false;
    }
    if (text) yield text;
  }
  const rest = decoder.decode();
  if (rest) yield rest;
}

/** CSV を 1 行ずつ読む（非同期ジェネレーター）。 */
export async function* parseCsvStream(source: Source, options: CsvStreamOptions = {}): AsyncGenerator<CsvRow<string[] | Record<string, string>>> {
  const delim = options.delimiter ?? ',';
  const quote = options.quote ?? '"';
  if ([...delim].length !== 1 || [...quote].length !== 1 || delim === quote || /[\r\n]/.test(delim + quote)) throw new CsvStreamError('区切り文字・引用符の指定が不正です', 0);
  const maxField = options.maxFieldLength ?? 1_000_000;
  const maxFields = options.maxFields ?? 10_000;
  const skipEmpty = options.skipEmptyLines ?? true;
  let names: string[] | null = Array.isArray(options.header) ? [...options.header] : null;
  const wantHeader = options.header === true;
  const asObject = options.header === true || Array.isArray(options.header);
  if (names) checkNames(names, 0);

  let line = 1; // いまの物理的な行
  let rowLine = 1;
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let quoted = false; // この欄は引用符で始まった
  let afterQuote = false; // 閉じ引用符の直後
  let pendingCr = false; // CR の次が LF かどうか、次のチャンクを見るまで待つ
  let rowHasData = false;

  const endField = () => {
    row.push(options.trim && !quoted ? field.trim() : field);
    if (row.length > maxFields) throw new CsvStreamError(`1 行の欄数が上限（${maxFields}）を超えました`, rowLine);
    field = '';
    quoted = false;
    afterQuote = false;
  };
  const emit = function* (): Generator<CsvRow<string[] | Record<string, string>>> {
    endField();
    const isEmpty = row.length === 1 && row[0] === '' && !rowHasData;
    const current = row;
    row = [];
    rowHasData = false;
    if (isEmpty && skipEmpty) return;
    if (wantHeader && names === null) {
      names = current.map((n) => n.trim());
      checkNames(names, rowLine);
      return;
    }
    if (!asObject) {
      yield { line: rowLine, row: current };
      return;
    }
    const n = names!.length;
    let fixed = current;
    if (current.length !== n) {
      if ((options.ragged ?? 'error') === 'error') throw new CsvStreamError(`欄の数が見出し（${n}）と違います: ${current.length}`, rowLine);
      if (options.ragged === 'pad') fixed = [...current.slice(0, n), ...Array<string>(Math.max(0, n - current.length)).fill('')];
    }
    const obj: Record<string, string> = Object.create(null) as Record<string, string>;
    names!.forEach((name, i) => {
      obj[name] = fixed[i] ?? '';
    });
    yield { line: rowLine, row: obj };
  };
  const newline = () => {
    line++;
  };

  for await (const text of textChunks(source, options.encoding ?? 'utf-8')) {
    for (let i = 0; i < text.length; i++) {
      const c = text[i]!;
      if (pendingCr) {
        pendingCr = false;
        if (c === '\n') continue; // CRLF の LF
      }
      if (inQuotes) {
        if (c === quote) {
          if (text[i + 1] === quote) {
            field += quote;
            i++;
          } else if (i + 1 >= text.length) {
            // 次のチャンクの先頭が引用符かもしれない（"" の途中で切れた）。次のチャンクを見るまで保留
            inQuotes = false;
            afterQuote = true;
            continue;
          } else {
            inQuotes = false;
            afterQuote = true;
          }
        } else {
          // 引用符の中の改行は、元の文字のまま欄に入れる（CRLF は CRLF のまま）。行番号は LF と、LF を伴わない CR で数える
          if (c === '\n' || (c === '\r' && text[i + 1] !== '\n')) newline();
          field += c;
          if (field.length > maxField) throw new CsvStreamError(`欄の長さが上限（${maxField}）を超えました（引用符が閉じていない可能性）`, rowLine);
        }
        continue;
      }
      if (afterQuote && c === quote) {
        // 閉じたあとにまた引用符 = "" のエスケープ（チャンクの切れ目をまたいだ場合）
        inQuotes = true;
        afterQuote = false;
        field += quote;
        continue;
      }
      if (c === delim) {
        endField();
        rowHasData = true;
      } else if (c === '\n' || c === '\r') {
        if (c === '\r') pendingCr = true;
        yield* emit();
        newline();
        rowLine = line;
      } else if (c === quote && field === '' && !quoted && !afterQuote) {
        inQuotes = true;
        quoted = true;
        rowHasData = true;
      } else {
        if (afterQuote) {
          if (options.strict) throw new CsvStreamError('閉じ引用符のあとに余分な文字があります', rowLine);
          afterQuote = false;
        } else if (c === quote && options.strict) throw new CsvStreamError('引用符のない欄の途中に " があります', rowLine);
        field += c;
        rowHasData = true;
        if (field.length > maxField) throw new CsvStreamError(`欄の長さが上限（${maxField}）を超えました`, rowLine);
      }
    }
  }
  if (inQuotes) throw new CsvStreamError('引用符が閉じていません', rowLine);
  if (field !== '' || row.length > 0 || quoted || rowHasData) yield* emit(); // 最後の行に改行がない場合
}

function checkNames(names: string[], line: number) {
  const seen = new Set<string>();
  for (const n of names) {
    if (!n) throw new CsvStreamError('見出しに空の名前があります', line);
    if (seen.has(n)) throw new CsvStreamError(`見出しが重複しています: ${n}`, line);
    if (n === '__proto__') throw new CsvStreamError('見出しに使えない名前です: __proto__', line);
    seen.add(n);
  }
}

/** ファイルを CSV として読む（gzip は非対応。必要なら zlib.createGunzip を挟んだストリームを渡す）。 */
export function readCsvFile(path: string, options: CsvStreamOptions = {}) {
  return parseCsvStream(createReadStream(path, { highWaterMark: 1 << 20 }), options);
}

// ---- 書き出し
export type CsvWriteOptions = {
  delimiter?: string;
  /** 行末。既定 '\r\n'（RFC 4180・Excel）。 */
  eol?: '\r\n' | '\n';
  /** 先頭に BOM（Excel で UTF-8 を文字化けさせない）。 */
  bom?: boolean;
  /** = + - @ タブ CR で始まる文字列の前に ' を付けて、表計算ソフトでの数式の実行を防ぐ（数値型はそのまま）。既定 true。 */
  formulaGuard?: boolean;
  /** 見出し行を出す列（オブジェクトの行を書くとき。省略すると最初の行のキー）。 */
  columns?: readonly string[];
};
export function formatCsvRow(values: readonly unknown[], options: CsvWriteOptions = {}): string {
  const d = options.delimiter ?? ',';
  const guard = options.formulaGuard !== false;
  return values
    .map((v) => {
      if (v === null || v === undefined) return '';
      let s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
      if (guard && typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /["\r\n]/.test(s) || s.includes(d) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    })
    .join(d);
}
/** 行（配列かオブジェクト）を CSV の文字列にして返す（チャンクごと。ストリームへ書き出せる）。 */
export async function* serializeCsv(rows: AsyncIterable<readonly unknown[] | Record<string, unknown>> | Iterable<readonly unknown[] | Record<string, unknown>>, options: CsvWriteOptions = {}): AsyncGenerator<string> {
  const eol = options.eol ?? '\r\n';
  let columns = options.columns ? [...options.columns] : null;
  let first = true;
  for await (const r of rows as AsyncIterable<readonly unknown[] | Record<string, unknown>>) {
    let out = first && options.bom ? '\uFEFF' : '';
    if (!Array.isArray(r)) {
      const obj = r as Record<string, unknown>;
      if (!columns) columns = Object.keys(obj);
      if (first) out += formatCsvRow(columns, { ...options, formulaGuard: false }) + eol;
      out += formatCsvRow(columns.map((c) => obj[c]), options) + eol;
    } else {
      out += formatCsvRow(r, options) + eol;
    }
    first = false;
    yield out;
  }
  if (first && options.bom) yield '\uFEFF';
}

// ---- 集計
export type AggregateSpec = {
  /** グループ化する列（省略すると全体で 1 グループ）。 */
  by?: readonly string[];
  /** 数値として合計・最小・最大・平均を求める列。数値にできない値は invalid として数える。 */
  numbers?: readonly string[];
  /** グループごとの最大数（既定 100,000。超えたらエラー）。 */
  maxGroups?: number;
};
export type AggregateResult = { key: Record<string, string>; count: number; stats: Record<string, { sum: number; min: number; max: number; avg: number; count: number; invalid: number }> };
/** オブジェクトの行（header: true で読んだもの）をグループごとに集計する。1 回の走査で、メモリはグループの数だけ。 */
export async function aggregateRows(rows: AsyncIterable<CsvRow<Record<string, string>>>, spec: AggregateSpec): Promise<AggregateResult[]> {
  const groups = new Map<string, AggregateResult>();
  const max = spec.maxGroups ?? 100_000;
  for await (const { row, line } of rows) {
    const keyValues = (spec.by ?? []).map((c) => {
      if (!(c in row)) throw new CsvStreamError(`列がありません: ${c}`, line);
      return row[c]!;
    });
    const key = JSON.stringify(keyValues);
    let g = groups.get(key);
    if (!g) {
      if (groups.size >= max) throw new CsvStreamError(`グループの数が上限（${max}）を超えました`, line);
      g = { key: Object.fromEntries((spec.by ?? []).map((c, i) => [c, keyValues[i]!])), count: 0, stats: {} };
      for (const c of spec.numbers ?? []) g.stats[c] = { sum: 0, min: Infinity, max: -Infinity, avg: 0, count: 0, invalid: 0 };
      groups.set(key, g);
    }
    g.count++;
    for (const c of spec.numbers ?? []) {
      if (!(c in row)) throw new CsvStreamError(`列がありません: ${c}`, line);
      const raw = row[c]!.trim().replace(/,/g, ''); // 1,234 のような桁区切りも読む
      const s = g.stats[c]!;
      if (raw === '' || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(raw)) {
        s.invalid++;
        continue;
      }
      const n = Number(raw);
      s.sum += n;
      s.min = Math.min(s.min, n);
      s.max = Math.max(s.max, n);
      s.count++;
    }
  }
  const out = [...groups.values()];
  for (const g of out) for (const s of Object.values(g.stats)) {
    s.avg = s.count ? s.sum / s.count : 0;
    if (!s.count) s.min = s.max = 0;
  }
  return out.sort((a, b) => (JSON.stringify(a.key) < JSON.stringify(b.key) ? -1 : 1));
}

// ---- JSON ⇄ CSV
/** オブジェクトを平らにする（{ a: { b: 1 } } → { 'a.b': 1 }）。配列は JSON の文字列。 */
export function flattenObject(obj: Record<string, unknown>, sep = '.', prefix = ''): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}${sep}${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) Object.assign(out, flattenObject(v as Record<string, unknown>, sep, key));
    else out[key] = Array.isArray(v) ? JSON.stringify(v) : v;
  }
  return out;
}
/** オブジェクトの配列を CSV の文字列のチャンクにする（列は全行のキーの和集合。最初に全行を見るので、巨大なデータでは columns を渡す）。 */
export function jsonToCsv(rows: readonly Record<string, unknown>[], options: CsvWriteOptions & { flatten?: boolean } = {}): AsyncGenerator<string> {
  const flat = options.flatten === false ? [...rows] : rows.map((r) => flattenObject(r));
  const columns = options.columns ?? [...new Set(flat.flatMap((r) => Object.keys(r)))];
  return serializeCsv(flat, { ...options, columns });
}
