// HTML の表（<table>）の抽出: 閉じタグが省略された崩れた HTML・入れ子の表・colspan / rowspan・HTML の実体参照に対応。外部ライブラリなし。スクリプトは実行しない。

export interface Cell {
  text: string;
  header: boolean;
  colspan: number;
  rowspan: number;
  /** 属性（id・class・data-* など）。 */
  attrs: Record<string, string>;
}
export interface Table {
  caption: string | null;
  /** 行ごとのセル（結合は展開前）。thead / tbody / tfoot の区別なく文書の順に並ぶ。 */
  rows: Cell[][];
  /** 何段目の表か（0 が最上位。セルの中の表は 1 以上）。 */
  depth: number;
  attrs: Record<string, string>;
}
export interface HtmlTableOptions {
  /** 入力の上限（文字数、既定 10MB）。 */
  maxLength?: number;
  /** <br> とブロック要素（p・div・li・見出しなど）の境界を、セルの本文で改行にする（既定 true）。false なら、本文をそのままつなぐ。 */
  blockNewlines?: boolean;
  /** colspan / rowspan の上限（既定 1000。HTML の仕様の上限）。巨大な値による大量のセルの生成を防ぐ。 */
  maxSpan?: number;
  /** 表・行・セルの数の上限（既定 各 100000）。 */
  maxNodes?: number;
}

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', yen: '¥', euro: '€', pound: '£', cent: '¢', sect: '§', deg: '°', plusmn: '±', times: '×', divide: '÷', middot: '·', bull: '•',
  hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', larr: '←', rarr: '→', uarr: '↑', darr: '↓', hearts: '♥', check: '✓', ensp: ' ', emsp: ' ', thinsp: ' ',
  frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', micro: 'µ', para: '¶', iexcl: '¡', iquest: '¿', eacute: 'é', egrave: 'è', agrave: 'à', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß', ntilde: 'ñ', ccedil: 'ç', infin: '∞', ne: '≠', le: '≤', ge: '≥',
};
/** HTML の実体参照（&amp; &#65; &#x41; と、よく使う名前つき）を展開する。未知の名前・不正な数値はそのまま残す（ブラウザと同じ）。セミコロンのない &amp / &lt なども展開する。 */
export const decodeEntities = (s: string): string =>
  s.replace(/&(?:#(\d{1,12})|#[xX]([0-9a-fA-F]{1,12})|([A-Za-z][A-Za-z0-9]{1,31}));?/g, (m, dec: string | undefined, hex: string | undefined, name: string | undefined) => {
    if (name !== undefined) {
      if (Object.prototype.hasOwnProperty.call(NAMED, name) && (m.endsWith(';') || ['amp', 'lt', 'gt', 'quot', 'nbsp', 'copy', 'reg'].includes(name))) return NAMED[name]!;
      return m;
    }
    let cp = dec !== undefined ? Number(dec) : parseInt(hex!, 16);
    if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) cp = 0xfffd;
    return String.fromCodePoint(cp);
  });

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style']);
const RCDATA = new Set(['textarea', 'title']);
const BLOCK = new Set(['p', 'div', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'section', 'article', 'header', 'footer', 'nav', 'aside', 'form', 'fieldset', 'hr', 'address', 'figure', 'figcaption', 'main']);

type Token = { t: 'start'; name: string; attrs: Record<string, string> } | { t: 'end'; name: string } | { t: 'text'; text: string };
function* tokenize(html: string): Generator<Token> {
  let i = 0;
  const n = html.length;
  let textStart = 0;
  const flush = function* (end: number) {
    if (end > textStart) yield { t: 'text', text: html.slice(textStart, end) } as Token;
  };
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    const c = html[lt + 1] ?? '';
    if (c === '!' || c === '?') {
      yield* flush(lt);
      let end: number;
      if (html.startsWith('<!--', lt)) {
        const e = html.indexOf('-->', lt + 4);
        end = e < 0 ? n : e + 3;
      } else {
        const e = html.indexOf('>', lt + 2);
        end = e < 0 ? n : e + 1;
      }
      i = textStart = end;
      continue;
    }
    if (c === '/') {
      const m = /^<\/([A-Za-z][^\s/>]*)[^>]*>?/.exec(html.slice(lt, lt + 300));
      if (!m) {
        i = lt + 1; // "</" だけ・不正: 文字として扱う
        continue;
      }
      yield* flush(lt);
      yield { t: 'end', name: m[1]!.toLowerCase() };
      i = textStart = lt + m[0].length;
      continue;
    }
    if (!/[A-Za-z]/.test(c)) {
      i = lt + 1; // 「a < b」のような、タグではない <
      continue;
    }
    // 開始タグ: 属性をたどる（引用符の中の > を飛ばす）
    let j = lt + 1;
    while (j < n && !/[\s/>]/.test(html[j]!)) j++;
    const name = html.slice(lt + 1, j).toLowerCase();
    const attrs: Record<string, string> = {};
    for (;;) {
      while (j < n && /[\s/]/.test(html[j]!)) j++;
      if (j >= n || html[j] === '>') break;
      let k = j;
      while (k < n && !/[\s=/>]/.test(html[k]!)) k++;
      const an = html.slice(j, k).toLowerCase();
      j = k;
      while (j < n && /\s/.test(html[j]!)) j++;
      let val = '';
      if (html[j] === '=') {
        j++;
        while (j < n && /\s/.test(html[j]!)) j++;
        const q = html[j];
        if (q === '"' || q === "'") {
          const e = html.indexOf(q, j + 1);
          val = html.slice(j + 1, e < 0 ? n : e);
          j = e < 0 ? n : e + 1;
        } else {
          let e = j;
          while (e < n && !/[\s>]/.test(html[e]!)) e++;
          val = html.slice(j, e);
          j = e;
        }
      }
      if (an && !Object.prototype.hasOwnProperty.call(attrs, an) && an !== '__proto__') attrs[an] = decodeEntities(val); // 同じ属性は最初のものだけ（HTML の仕様）
    }
    yield* flush(lt);
    yield { t: 'start', name, attrs };
    i = textStart = Math.min(n, j + 1);
    if (RAW.has(name) || RCDATA.has(name)) {
      const re = new RegExp(`</${name}(?=[\\s/>])`, 'i');
      const m = re.exec(html.slice(i));
      const end = m ? i + m.index : n;
      if (RCDATA.has(name) && end > i) yield { t: 'text', text: html.slice(i, end) };
      const close = html.indexOf('>', end);
      yield { t: 'end', name };
      i = textStart = close < 0 ? n : close + 1;
    }
  }
  yield* flush(n);
}

interface RowBuilder {
  cells: { text: string[]; header: boolean; colspan: number; rowspan: number; attrs: Record<string, string> }[];
}
interface TableCtx {
  table: Table;
  row: RowBuilder | null;
  cell: RowBuilder['cells'][number] | null;
  inCaption: boolean;
  caption: string[];
}
const norm = (parts: string[], block: boolean): string => {
  let s = parts.join('');
  s = s.replace(/[ \t\n\r\f]+/g, ' '); // 空白は 1 つに（  は残す）
  if (block) s = s.replace(/ ?\u0001 ?/g, '\n'); // ブロックの境界の印
  else s = s.replace(/\u0001/g, '');
  return s.replace(/\n{2,}/g, '\n').replace(/^[ \n]+|[ \n]+$/g, '');
};
const spanOf = (v: string | undefined, max: number, min: number): number => {
  const n = /^\s*\+?(\d+)/.exec(v ?? '')?.[1];
  const x = n === undefined ? 1 : Number(n);
  return Math.min(max, Math.max(min, x));
};

/** HTML からすべての表（入れ子の表も別々に）を取り出す。順序は、開始タグが現れた順（外側が先）。 */
export const extractTables = (html: string, { maxLength = 10_000_000, blockNewlines = true, maxSpan = 1000, maxNodes = 100_000 }: HtmlTableOptions = {}): Table[] => {
  if (html.length > maxLength) throw new RangeError(`HTML が大きすぎます（${html.length} > ${maxLength} 文字）`);
  const tables: Table[] = [];
  const stack: TableCtx[] = [];
  let nodes = 0;
  const count = () => {
    if (++nodes > maxNodes * 3) throw new RangeError('表・行・セルの数が上限を超えました');
  };
  const closeCell = (ctx: TableCtx) => {
    if (ctx.cell && ctx.row) {
      ctx.row.cells.push(ctx.cell);
    }
    ctx.cell = null;
  };
  const closeRow = (ctx: TableCtx) => {
    closeCell(ctx);
    if (ctx.row) {
      ctx.table.rows.push(ctx.row.cells.map((c) => ({ text: norm(c.text, blockNewlines), header: c.header, colspan: c.colspan, rowspan: c.rowspan, attrs: c.attrs })));
    }
    ctx.row = null;
  };
  const closeTable = () => {
    const ctx = stack.pop()!;
    closeRow(ctx);
    ctx.table.caption = ctx.caption.length ? norm(ctx.caption, blockNewlines) : ctx.table.caption;
  };
  const addText = (s: string) => {
    for (const ctx of stack) {
      if (ctx.cell) ctx.cell.text.push(s); // 入れ子の表の本文は、外側のセルの本文にも含まれる（textContent と同じ）
      else if (ctx.inCaption) ctx.caption.push(s);
    }
  };
  const top = () => stack[stack.length - 1];
  for (const tok of tokenize(html)) {
    if (tok.t === 'text') {
      addText(decodeEntities(tok.text));
      continue;
    }
    const name = tok.name;
    if (tok.t === 'start') {
      if (name === 'table') {
        count();
        const t: Table = { caption: null, rows: [], depth: stack.length, attrs: tok.attrs };
        tables.push(t);
        stack.push({ table: t, row: null, cell: null, inCaption: false, caption: [] });
        continue;
      }
      const ctx = top();
      if (ctx) {
        if (name === 'caption') {
          ctx.inCaption = true;
          ctx.table.caption ??= ''; // <caption> があれば、空でも caption は空文字
        }
        else if (name === 'tr') {
          count();
          closeRow(ctx);
          ctx.inCaption = false;
          ctx.row = { cells: [] };
        } else if (name === 'td' || name === 'th') {
          count();
          closeCell(ctx);
          ctx.inCaption = false;
          if (!ctx.row) ctx.row = { cells: [] }; // tr のないセルは、行が省略されたとみなす
          ctx.cell = { text: [], header: name === 'th', colspan: spanOf(tok.attrs.colspan, maxSpan, 1), rowspan: spanOf(tok.attrs.rowspan, maxSpan, 0) || 1, attrs: tok.attrs };
        } else if (name === 'thead' || name === 'tbody' || name === 'tfoot') {
          closeRow(ctx);
          ctx.inCaption = false;
        } else if (name === 'br' && ctx.cell) ctx.cell.text.push(blockNewlines ? '\u0001' : '');
        else if (BLOCK.has(name) && (ctx.cell || ctx.inCaption)) addText('\u0001');
      } else if (name === 'br' || BLOCK.has(name)) {
        /* 表の外 */
      }
      continue;
    }
    // 終了タグ
    if (VOID.has(name)) continue;
    const ctx = top();
    if (name === 'table') {
      if (ctx) closeTable();
    } else if (ctx) {
      if (name === 'td' || name === 'th') closeCell(ctx);
      else if (name === 'tr') closeRow(ctx);
      else if (name === 'caption') ctx.inCaption = false;
      else if (name === 'thead' || name === 'tbody' || name === 'tfoot') closeRow(ctx);
      else if (BLOCK.has(name) && (ctx.cell || ctx.inCaption)) addText('\u0001');
    }
  }
  while (stack.length) closeTable();
  return tables;
};

/** colspan / rowspan を展開した、長方形の文字列の表にする。結合されたセルには、fill: 'repeat'（同じ文字列）か 'empty'（空）を入れる。 */
export const expandTable = (table: Table, { fill = 'repeat', maxCells = 1_000_000 }: { fill?: 'repeat' | 'empty'; maxCells?: number } = {}): string[][] => {
  const grid: (string | undefined)[][] = [];
  let cells = 0;
  table.rows.forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of row) {
      while (grid[r]![c] !== undefined) c++;
      for (let dr = 0; dr < cell.rowspan; dr++) {
        for (let dc = 0; dc < cell.colspan; dc++) {
          if (++cells > maxCells) throw new RangeError('展開した表のセル数が上限を超えました（colspan / rowspan が大きすぎます）');
          const rr = r + dr;
          if (rr >= table.rows.length) continue; // 行の数を超える rowspan は切る（ブラウザと同じ）
          (grid[rr] ??= [])[c + dc] = dr === 0 && dc === 0 ? cell.text : fill === 'repeat' ? cell.text : '';
        }
      }
      c += cell.colspan;
    }
  });
  const width = Math.max(0, ...grid.map((r) => r?.length ?? 0));
  return Array.from({ length: table.rows.length }, (_, r) => Array.from({ length: width }, (_, c) => grid[r]?.[c] ?? ''));
};

/** 先頭の headerRows 行を列名にして、オブジェクトの配列にする。列名が空・重複なら col2・name_2 のように重ならない名前にする。 */
export const tableToObjects = (grid: string[][], { headerRows = 1 }: { headerRows?: number } = {}): Record<string, string>[] => {
  if (grid.length <= headerRows - 1 || headerRows < 1) return grid.map((r) => Object.fromEntries(r.map((v, i) => [`col${i + 1}`, v])));
  const width = Math.max(0, ...grid.map((r) => r.length));
  const used = new Set<string>();
  const names = Array.from({ length: width }, (_, c) => {
    let base = grid.slice(0, headerRows).map((r) => r[c] ?? '').filter(Boolean).join(' ').trim() || `col${c + 1}`;
    let name = base;
    for (let k = 2; used.has(name); k++) name = `${base}_${k}`;
    used.add(name);
    base = name;
    return name;
  });
  return grid.slice(headerRows).map((row) => {
    const o: Record<string, string> = {};
    names.forEach((n, c) => Object.defineProperty(o, n, { value: row[c] ?? '', enumerable: true, writable: true, configurable: true }));
    return o;
  });
};
