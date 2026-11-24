// Markdown → HTML（CommonMark 0.31 の主要部分 + GFM の表・取り消し線）。外部ライブラリなし。生の HTML は既定でエスケープし、危険な URL（javascript: など）は無効にする。
export interface MarkdownOptions {
  /** 生の HTML をそのまま通す（既定 false: 文字として表示）。信頼できる入力にだけ使うこと。 */
  html?: boolean;
  /** GFM の表（既定 true）。 */
  tables?: boolean;
  /** GFM の取り消し線 ~~text~~（既定 true）。 */
  strikethrough?: boolean;
  /** 改行（ソフトブレーク）を <br /> にする（既定 false）。 */
  breaks?: boolean;
  /** 入力の上限（文字数、既定 5MB）。 */
  maxLength?: number;
  /** 入れ子の深さの上限（既定 100。引用・リスト・強調など）。 */
  maxDepth?: number;
}

// ---------------------------------------------------------------- ユーティリティ
const escapeHtml = (s: string): string => s.replace(/[&<>"]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'));
const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', yen: '¥', euro: '€', pound: '£', cent: '¢', sect: '§', deg: '°', times: '×', divide: '÷', middot: '·', bull: '•', larr: '←', rarr: '→', uarr: '↑', darr: '↓',
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ntilde: 'ñ', frac12: '½', hearts: '♥', ensp: ' ', emsp: ' ',
};
/** 文字参照（&amp; &#35; &#x1F; と、よく使う名前つき）を展開する。不正なものはそのまま。 */
const decodeEntity = (s: string): string =>
  s.replace(/&(?:#([0-9]{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,31}));/g, (m, d?: string, h?: string, n?: string) => {
    if (n !== undefined) return Object.prototype.hasOwnProperty.call(ENTITIES, n) ? ENTITIES[n]! : m;
    let cp = d !== undefined ? Number(d) : parseInt(h!, 16);
    if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) cp = 0xfffd;
    return String.fromCodePoint(cp);
  });
const unescapeMd = (s: string): string => s.replace(/\\([!-/:-@[-`{-~])/g, '$1');
const unescapeAll = (s: string): string => decodeEntity(unescapeMd(s));
const normalizeRef = (s: string): string => s.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase();
/** リンクの URL を、HTML に出してよい形にする（空白・日本語などを %エンコード、既存の %XX は維持）。 */
const encodeUrl = (url: string): string => {
  let out = '';
  for (let i = 0; i < url.length; i++) {
    const c = url[i]!;
    if (c === '%' && /^[0-9a-fA-F]{2}$/.test(url.slice(i + 1, i + 3))) out += url.slice(i, i + 3), (i += 2);
    else if (/[;/?:@&=+$,\-_.!~*'()#A-Za-z0-9]/.test(c)) out += c;
    else if (c === '[' || c === ']') out += c;
    else {
      const cp = url.codePointAt(i)!;
      if (cp > 0xffff) i++;
      if (cp >= 0xd800 && cp <= 0xdfff) out += '%EF%BF%BD';
      else out += encodeURIComponent(String.fromCodePoint(cp)).replace(/[!'()*]/g, (x) => `%${x.charCodeAt(0).toString(16).toUpperCase()}`);
    }
  }
  return out;
};
const BAD_PROTO = /^(vbscript|javascript|file|data):/i;
const GOOD_DATA = /^data:image\/(gif|png|jpeg|webp);/i;
const validateUrl = (url: string): boolean => {
  const u = url.trim().toLowerCase();
  return BAD_PROTO.test(u) ? GOOD_DATA.test(u) : true;
};

// ---------------------------------------------------------------- ブロック
type BlockType = 'document' | 'block_quote' | 'list' | 'item' | 'paragraph' | 'heading' | 'code_block' | 'thematic_break' | 'html_block' | 'table';
interface ListData {
  type: 'bullet' | 'ordered';
  tight: boolean;
  bulletChar: string;
  start: number;
  delimiter: string;
  padding: number;
  markerOffset: number;
}
class Block {
  open = true;
  parent: Block | null = null;
  children: Block[] = [];
  content = '';
  lines: string[] = [];
  level = 0;
  info = '';
  fenced = false;
  fenceChar = '';
  fenceLength = 0;
  fenceOffset = 0;
  listData: ListData | null = null;
  lastLineBlank = false;
  lastLineChecked = false;
  hidden = false;
  /** フェンスつきコードが、閉じられないまま入力の終わりに達した。 */
  unclosed = false;
  /** HTML ブロックの種類（1〜7）。 */
  htmlType = 0;
  startLine = 0;
  align: ('left' | 'center' | 'right' | null)[] = [];
  header: string[] = [];
  rows: string[][] = [];
  constructor(public type: BlockType) {}
  append(c: Block): void {
    c.parent = this;
    this.children.push(c);
  }
  /** 最後の子まで、開いているブロックの鎖をたどる。 */
}
const reNonSpace = /[^ \t\f\v\r\n]/;
const isBlank = (s: string): boolean => !reNonSpace.test(s);
const reThematic = /^(?:\*[ \t]*){3,}$|^(?:_[ \t]*){3,}$|^(?:-[ \t]*){3,}$/;
const reATX = /^#{1,6}(?:[ \t]+|$)/;
const reCodeFence = /^`{3,}(?!.*`)|^~{3,}/;
const reClosingFence = /^(?:`{3,}|~{3,})(?=[ \t]*$)/;
const reSetext = /^(?:=+|-+)[ \t]*$/;
const reBullet = /^[*+-]/;
const reOrdered = /^(\d{1,9})([.)])/;
const BLOCK_TAGS = 'address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title|tr|track|ul';
const HTML_BLOCK_OPEN: RegExp[] = [
  /^<(?:script|pre|style|textarea)(?:\s|>|$)/i,
  /^<!--/,
  /^<[?]/,
  /^<![A-Za-z]/,
  /^<!\[CDATA\[/,
  new RegExp(`^</?(?:${BLOCK_TAGS})(?:\\s|/?>|$)`, 'i'),
  /^(?:<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w:.-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[A-Za-z][A-Za-z0-9-]*\s*>)\s*$/,
];
const HTML_BLOCK_CLOSE: (RegExp | null)[] = [/<\/(?:script|pre|style|textarea)>/i, /-->/, /\?>/, />/, /\]\]>/, null, null];
const reTableDelim = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

interface Parsed {
  doc: Block;
  refs: Map<string, { href: string; title: string | null }>;
}
const splitCells = (line: string): string[] => {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (c === '\\' && s[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (c === '|') {
      cells.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  cells.push(cur.trim());
  return cells;
};
const parseBlocks = (input: string, o: Required<Pick<MarkdownOptions, 'html' | 'tables' | 'maxDepth'>>): Parsed => {
  const doc = new Block('document');
  const refs: Parsed['refs'] = new Map();
  let tip: Block = doc;
  let oldtip: Block = doc;
  let lastMatched: Block = doc;
  let allClosed = true;
  let line = '';
  let offset = 0;
  let column = 0;
  let nextNonspace = 0;
  let nextNonspaceColumn = 0;
  let indent = 0;
  let indented = false;
  let blank = false;
  let partiallyConsumedTab = false;
  let lineNumber = 0;
  const peek = (i: number) => line[i] ?? '';
  const findNextNonspace = () => {
    let i = offset;
    let cols = column;
    let c: string;
    while ((c = line[i] ?? '') !== '') {
      if (c === ' ') {
        i++;
        cols++;
      } else if (c === '\t') {
        i++;
        cols += 4 - (cols % 4);
      } else break;
    }
    blank = c === '\n' || c === '\r' || c === '';
    nextNonspace = i;
    nextNonspaceColumn = cols;
    indent = nextNonspaceColumn - column;
    indented = indent >= 4;
  };
  const advanceOffset = (count: number, columns: boolean) => {
    let c: string;
    while (count > 0 && (c = line[offset] ?? '') !== '') {
      if (c === '\t') {
        const charsToTab = 4 - (column % 4);
        if (columns) {
          partiallyConsumedTab = charsToTab > count;
          const charsToAdvance = charsToTab > count ? count : charsToTab;
          column += charsToAdvance;
          offset += partiallyConsumedTab ? 0 : 1;
          count -= charsToAdvance;
        } else {
          partiallyConsumedTab = false;
          column += charsToTab;
          offset += 1;
          count -= 1;
        }
      } else {
        partiallyConsumedTab = false;
        offset += 1;
        column += 1;
        count -= 1;
      }
    }
  };
  const advanceNextNonspace = () => {
    offset = nextNonspace;
    column = nextNonspaceColumn;
    partiallyConsumedTab = false;
  };
  const addLine = () => {
    let rest = line.slice(offset);
    if (partiallyConsumedTab) {
      offset += 1;
      const charsToTab = 4 - (column % 4);
      rest = ' '.repeat(charsToTab) + line.slice(offset);
    }
    tip.lines.push(rest);
  };
  /** 段落の内容が、リンク参照定義だけで終わっている（そのあとの行は、段落の続きにならない）。 */
  const refOnly = (b: Block, next = ''): boolean => {
    if (b.type !== 'paragraph' || b.lines.length === 0) return false;
    const text0 = b.lines.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
    let at = 0;
    let any = false;
    let lastTitled = true;
    for (;;) {
      const m = parseRefDef(text0, at);
      if (!m) break;
      any = true;
      lastTitled = m.title !== null;
      at += m.length;
    }
    const text = text0.slice(at);
    // タイトルのない定義のあとに、引用符で始まる行が来たら、その行はタイトルになりうる（段落はまだ閉じない）
    if (any && !lastTitled && /^\s*["'(]/.test(next)) return false;
    return any && isBlank(text);
  };
  const canContain = (parent: Block, child: BlockType): boolean => {
    switch (parent.type) {
      case 'document': case 'block_quote': case 'item': return child !== 'item';
      case 'list': return child === 'item';
      default: return false;
    }
  };
  const depthOf = (b: Block): number => {
    let d = 0;
    for (let p: Block | null = b; p; p = p.parent) d++;
    return d;
  };
  const finalize = (block: Block): void => {
    const above = block.parent;
    block.open = false;
    switch (block.type) {
      case 'paragraph': {
        let text = block.lines.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
        // 先頭のリンク参照定義を取り出す
        let hasRef = false;
        let at = 0;
        for (;;) {
          const m = parseRefDef(text, at);
          if (!m) break;
          hasRef = true;
          if (!refs.has(m.label)) refs.set(m.label, { href: m.href, title: m.title });
          at += m.length;
        }
        text = text.slice(at);
        block.content = text.replace(/[ \t]+$/, '');
        if (hasRef && isBlank(text)) block.hidden = true; // 参照定義だけの段落は、出力に現れない（リストの「ゆるい / 密」の判定には残す）
        break;
      }
      case 'code_block':
        if (block.fenced) {
          const first = block.lines[0] ?? '';
          block.info = unescapeAll(first.trim());
          block.content = block.lines.slice(1).join('\n') + (block.lines.length > 1 ? '\n' : '');
          if (block.unclosed && endsWithoutNewline && block.lines.length > 1) block.content = block.content.slice(0, -1); // 閉じられないまま、改行のない入力の終わりに達した
        } else {
          const ls = block.lines.slice();
          while (ls.length && isBlank(ls[ls.length - 1]!)) ls.pop();
          block.content = ls.join('\n') + (ls.length ? '\n' : '');
        }
        break;
      case 'html_block':
        block.content = block.lines.join('\n') + '\n';
        break;
      case 'list': {
        const items = block.children;
        block.listData!.tight = true;
        outer: for (let i = 0; i < items.length; i++) {
          const item = items[i]!;
          if (endsWithBlankLine(item) && i < items.length - 1) {
            block.listData!.tight = false;
            break;
          }
          for (let j = 0; j < item.children.length; j++) {
            if (endsWithBlankLine(item.children[j]!) && (i < items.length - 1 || j < item.children.length - 1)) {
              block.listData!.tight = false;
              break outer;
            }
          }
        }
        break;
      }
      default:
        break;
    }
    tip = above ?? doc;
  };
  const endsWithBlankLine = (block: Block | null): boolean => {
    while (block) {
      if (block.lastLineBlank) return true;
      if (!block.lastLineChecked && (block.type === 'list' || block.type === 'item')) {
        block.lastLineChecked = true;
        block = block.children[block.children.length - 1] ?? null;
      } else {
        block.lastLineChecked = true;
        break;
      }
    }
    return false;
  };
  const addChild = (type: BlockType): Block => {
    while (!canContain(tip, type)) finalize(tip);
    const b = new Block(type);
    b.startLine = lineNumber;
    if (depthOf(tip) > o.maxDepth) throw new RangeError('入れ子が深すぎます');
    tip.append(b);
    tip = b;
    return b;
  };
  const closeUnmatchedBlocks = () => {
    if (!allClosed) {
      while (oldtip !== lastMatched) {
        const parent = oldtip.parent ?? doc;
        finalize(oldtip);
        oldtip = parent;
      }
      allClosed = true;
    }
  };
  const parseListMarker = (container: Block): ListData | null => {
    const rest = line.slice(nextNonspace);
    if (indent >= 4) return null;
    // 段落を中断できるのは、1 から始まる番号つき・中身のある項目だけ（参照定義だけの段落は、中断されうる段落ではない）。必要なときだけ調べる
    const isPara = () => container.type === 'paragraph' && !refOnly(container, '');
    let data: ListData;
    let m: RegExpExecArray | null;
    if ((m = reBullet.exec(rest))) data = { type: 'bullet', tight: true, bulletChar: m[0], start: 1, delimiter: '', padding: 0, markerOffset: indent };
    else if ((m = reOrdered.exec(rest)) && (m[1] === '1' || !isPara())) data = { type: 'ordered', tight: true, bulletChar: '', start: parseInt(m[1]!, 10), delimiter: m[2]!, padding: 0, markerOffset: indent };
    else return null;
    const next = peek(nextNonspace + m![0].length);
    if (next !== '' && next !== ' ' && next !== '\t') return null;
    if (container.type === 'paragraph' && !reNonSpace.test(line.slice(nextNonspace + m![0].length)) && isPara()) return null; // 空の項目は段落を中断できない
    advanceNextNonspace();
    advanceOffset(m![0].length, true);
    const spacesStartCol = column;
    const spacesStartOffset = offset;
    do {
      advanceOffset(1, true);
      var nx = peek(offset);
    } while (column - spacesStartCol < 5 && (nx === ' ' || nx === '\t'));
    const blankItem = peek(offset) === '';
    const spacesAfterMarker = column - spacesStartCol;
    if (spacesAfterMarker >= 5 || spacesAfterMarker < 1 || blankItem) {
      data.padding = m![0].length + 1;
      column = spacesStartCol;
      offset = spacesStartOffset;
      if (peek(offset) === ' ' || peek(offset) === '\t') advanceOffset(1, true);
    } else data.padding = m![0].length + spacesAfterMarker;
    return data;
  };
  const listsMatch = (a: ListData, b: ListData): boolean => a.type === b.type && a.delimiter === b.delimiter && a.bulletChar === b.bulletChar;
  /** 新しいブロックの開始を試す。1: コンテナを開いた、2: 葉を開いた、0: なし。 */
  const blockStarts = (container: Block): number => {
    if (!indented && peek(nextNonspace) === '>') {
      advanceNextNonspace();
      advanceOffset(1, false);
      if (peek(offset) === ' ' || peek(offset) === '\t') advanceOffset(1, true);
      closeUnmatchedBlocks();
      addChild('block_quote');
      return 1;
    }
    const rest = line.slice(nextNonspace);
    let m: RegExpExecArray | null;
    if (!indented && (m = reATX.exec(rest))) {
      advanceNextNonspace();
      advanceOffset(m[0].length, false);
      closeUnmatchedBlocks();
      const b = addChild('heading');
      b.level = m[0].trim().length;
      const text = line.slice(offset).replace(/^[ \t]*#+[ \t]*$/, '').replace(/[ \t]+#+[ \t]*$/, '');
      b.content = text.trim();
      advanceOffset(line.length - offset, false);
      return 2;
    }
    if (!indented && (m = reCodeFence.exec(rest))) {
      const fenceLength = m[0].length;
      closeUnmatchedBlocks();
      const b = addChild('code_block');
      b.fenced = true;
      b.fenceLength = fenceLength;
      b.fenceChar = m[0][0]!;
      b.fenceOffset = indent;
      advanceNextNonspace();
      advanceOffset(fenceLength, false);
      return 2;
    }
    if (!indented && o.html && rest[0] === '<') {
      for (let ty = 1; ty <= 7; ty++) {
        if (!HTML_BLOCK_OPEN[ty - 1]!.test(rest)) continue;
        if (ty === 7 && container.type === 'paragraph') continue; // 7 番目の種類は、段落を中断できない
        closeUnmatchedBlocks();
        const hb = addChild('html_block');
        hb.htmlType = ty;
        return 2;
      }
    }
    if (!indented && container.type === 'paragraph' && (m = reSetext.exec(rest)) && container.lines.length > 0) {
      // 参照定義を除いた残りが空なら、見出しにはならない（区切り線などとして扱う）
      const full = container.lines.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
      let tat = 0;
      for (;;) {
        const r = parseRefDef(full, tat);
        if (!r) break;
        tat += r.length;
      }
      const t = full.slice(tat);
      if (t.length > 0 && !isBlank(t)) {
        closeUnmatchedBlocks();
        const text = container.lines.map((l) => l.replace(/^[ \t]+/, '')).join('\n');
        let rat = 0;
        for (;;) {
          const r = parseRefDef(text, rat);
          if (!r) break;
          if (!refs.has(r.label)) refs.set(r.label, { href: r.href, title: r.title });
          rat += r.length;
        }
        const rest2 = text.slice(rat);
        const h = new Block('heading');
        h.level = m[0][0] === '=' ? 1 : 2;
        h.content = rest2.replace(/[ \t]+$/, '');
        const parent = container.parent!;
        parent.children[parent.children.indexOf(container)] = h;
        h.parent = parent;
        container.open = false;
        tip = h;
        advanceOffset(line.length - offset, false);
        return 2;
      }
    }
    if (!indented && reThematic.test(rest)) {
      closeUnmatchedBlocks();
      addChild('thematic_break');
      advanceOffset(line.length - offset, false);
      return 2;
    }
    const data = (!indented || container.type === 'list') && parseListMarker(container);
    if (data) {
      closeUnmatchedBlocks();
      if (tip.type !== 'list' || !listsMatch(tip.listData!, data)) {
        const l = addChild('list');
        l.listData = data;
      }
      const item = addChild('item');
      item.listData = data;
      return 1;
    }
    if (indented && (tip.type !== 'paragraph' || refOnly(tip, line.slice(nextNonspace))) && !blank) {
      advanceOffset(4, true);
      closeUnmatchedBlocks();
      addChild('code_block');
      return 2;
    }
    return 0;
  };
  const continues = (b: Block): 0 | 1 | 2 => {
    switch (b.type) {
      case 'document': return 0;
      case 'list': return 0;
      case 'block_quote':
        if (!indented && peek(nextNonspace) === '>') {
          advanceNextNonspace();
          advanceOffset(1, false);
          if (peek(offset) === ' ' || peek(offset) === '\t') advanceOffset(1, true);
          return 0;
        }
        return 1;
      case 'item':
        if (blank) {
          if (b.children.length === 0) return 1;
          advanceNextNonspace();
        } else if (indent >= b.listData!.markerOffset + b.listData!.padding) advanceOffset(b.listData!.markerOffset + b.listData!.padding, true);
        else return 1;
        return 0;
      case 'heading': case 'thematic_break': return 1;
      case 'code_block':
        if (b.fenced) {
          const m = indent <= 3 && peek(nextNonspace) === b.fenceChar ? reClosingFence.exec(line.slice(nextNonspace)) : null;
          if (m && m[0].length >= b.fenceLength && m[0][0] === b.fenceChar) {
            b.unclosed = false;
            finalize(b);
            return 2;
          }
          let i = b.fenceOffset;
          while (i > 0 && (peek(offset) === ' ' || peek(offset) === '\t')) {
            advanceOffset(1, true);
            i--;
          }
          return 0;
        }
        if (indent >= 4) {
          advanceOffset(4, true);
          return 0;
        }
        if (blank) {
          advanceNextNonspace();
          return 0;
        }
        return 1;
      case 'html_block': return blank && (b.htmlType === 6 || b.htmlType === 7) ? 1 : 0;
      case 'table': return blank ? 1 : 0;
      case 'paragraph': return blank ? 1 : 0;
      default: return 1;
    }
  };
  const endsWithoutNewline = input.length > 0 && !/[\r\n]$/.test(input);
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  for (const ln of lines) {
    lineNumber++;
    line = ln.replace(/\u0000/g, '\uFFFD');
    offset = 0;
    column = 0;
    blank = false;
    partiallyConsumedTab = false;
    let container: Block = doc;
    oldtip = tip;
    // 1. 開いているブロックのうち、この行が続けているものを調べる
    let all = true;
    for (;;) {
      const lastChild: Block | undefined = container.children[container.children.length - 1];
      if (!lastChild || !lastChild.open) break;
      container = lastChild;
      findNextNonspace();
      const r = continues(container);
      if (r === 0) continue;
      if (r === 1) {
        container = container.parent!;
        all = false;
        break;
      }
      all = true; // 2: 行を処理し終えた（閉じ囲い）
      container = null as unknown as Block;
      break;
    }
    if (container === (null as unknown as Block)) {
      lastMatched = doc;
      continue;
    }
    allClosed = all && container === oldtip;
    allClosed = all;
    lastMatched = container;
    let matchedLeaf = container.type !== 'paragraph' && (container.type === 'code_block' || container.type === 'html_block' || container.type === 'heading' || container.type === 'thematic_break');
    // 2. 新しいブロックの開始
    while (!matchedLeaf) {
      findNextNonspace();
      if (!indented && !reNonSpace.test(line.slice(nextNonspace))) {
        advanceNextNonspace();
        break;
      }
      const res = blockStarts(container);
      if (res === 1) container = tip;
      else if (res === 2) {
        container = tip;
        matchedLeaf = true;
      } else {
        advanceNextNonspace();
        break;
      }
    }
    if (!allClosed && !blank && tip.type === 'paragraph' && !refOnly(tip, line.slice(offset))) {
      // 3. 遅延継続（lazy continuation）
      addLine();
    } else {
      closeUnmatchedBlocks();
      if (blank && container.children.length > 0) container.children[container.children.length - 1]!.lastLineBlank = true;
      const t: BlockType = container.type;
      const lastLineBlank = blank && !(t === 'block_quote' || (t === 'code_block' && container.fenced) || (t === 'item' && container.children.length === 0 && container.startLine === lineNumber));
      let cont: Block | null = container;
      while (cont) {
        cont.lastLineBlank = lastLineBlank;
        cont = cont.parent;
      }
      if (t === 'code_block' || t === 'html_block') {
        addLine();
        if (t === 'html_block' && container.htmlType >= 1 && container.htmlType <= 5 && HTML_BLOCK_CLOSE[container.htmlType - 1]!.test(line.slice(offset))) finalize(container);
      }
      else if (offset < line.length && !blank) {
        // 表の判定: 段落の最後の行が見出し、この行が区切り行（それ以前の行は、そのまま段落として残る）
        if (o.tables && container.type === 'paragraph' && container.lines.length >= 1 && reTableDelim.test(line.slice(offset)) && line.includes('-') && container.lines[container.lines.length - 1]!.includes('|')) {
          const head = splitCells(container.lines[container.lines.length - 1]!);
          const delim = splitCells(line.slice(offset));
          if (head.length === delim.length && delim.every((c) => /^:?-+:?$/.test(c))) {
            const para = container;
            para.lines.pop();
            const table = new Block('table');
            table.startLine = lineNumber;
            table.header = head;
            table.align = delim.map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null));
            const parent = para.parent!;
            if (para.lines.length === 0) parent.children.splice(parent.children.indexOf(para), 1, table);
            else {
              finalize(para);
              parent.children.push(table);
            }
            table.parent = parent;
            tip = table;
            continue;
          }
        }
        if (container.type === 'table') {
          const cells = splitCells(line.slice(offset));
          const w = container.header.length;
          container.rows.push(Array.from({ length: w }, (_, i) => cells[i] ?? ''));
          continue;
        }
        if (t !== 'paragraph') {
          container = addChild('paragraph');
          advanceNextNonspace();
        }
        addLine();
      }
    }
  }
  for (let b: Block | null = tip; b; b = b.parent) if (b.type === 'code_block' && b.fenced && b.open) b.unclosed = true; // 入力の終わりまで閉じられなかったフェンス
  while (tip !== doc) finalize(tip);
  finalize(doc);
  return { doc, refs };
};

const RE_REFDEF = /[ ]{0,3}\[((?:[^\\\[\]]|\\.){1,999})\]:[ \t]*\n?[ \t]*(?:<((?:[^<>\n\\]|\\.)*)>|([^\s<][^\s]*))/y;
const RE_REFTITLE = /(?:[ \t]*\n[ \t]*|[ \t]+)(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|\(((?:[^()\\]|\\.)*)\))[ \t]*(?:\n|$)/y;
const RE_REFEOL = /[ \t]*(?:\n|$)/y;
/** `from` の位置にあるリンク参照定義 `[label]: url "title"` を 1 つ読む（length は from からの長さ）。 */
function parseRefDef(text: string, from = 0): { label: string; href: string; title: string | null; length: number } | null {
  RE_REFDEF.lastIndex = from;
  const m = RE_REFDEF.exec(text);
  if (!m || /^\s*$/.test(m[1]!)) return null;
  const href = m[2] !== undefined ? m[2] : m[3]!;
  let end = RE_REFDEF.lastIndex;
  let title: string | null = null;
  RE_REFTITLE.lastIndex = end;
  const t = RE_REFTITLE.exec(text);
  if (t) {
    title = t[1] ?? t[2] ?? t[3] ?? '';
    end = RE_REFTITLE.lastIndex;
  } else {
    RE_REFEOL.lastIndex = end;
    if (!RE_REFEOL.exec(text)) return null;
    end = RE_REFEOL.lastIndex;
  }
  return { label: normalizeRef(m[1]!), href: unescapeAll(href), title: title === null ? null : unescapeAll(title), length: end - from };
}

// ---------------------------------------------------------------- インライン
interface InlineCtx {
  refs: Parsed['refs'];
  o: Required<MarkdownOptions>;
}
const isPunct = (c: string): boolean => c !== '' && /[!-/:-@[-`{-~\p{P}\p{S}]/u.test(c);
const isSpace = (c: string): boolean => c === '' || /[\s ]/.test(c);
interface Delim {
  ch: string;
  count: number;
  origCount: number;
  canOpen: boolean;
  canClose: boolean;
  /** 残っている区切りの文字（強調に使われた分は減る）。 */
  text: string;
  /** この区切りの前・後ろに出力するタグ。 */
  before: string[];
  after: string[];
  prev: Delim | null;
  next: Delim | null;
}
const renderInline = (src: string, ctx: InlineCtx): string => {
  // 出力は、文字列の列と、強調の開閉を後で差し込む位置の印で作る
  type Item = { kind: 'text'; html: string } | { kind: 'delim'; d: Delim } | { kind: 'open'; html: string } | { kind: 'close'; html: string } | { kind: 'bracket'; html: string };
  const items: Item[] = [];
  const delims: Delim[] = [];
  const brackets: { image: boolean; start: number; itemIndex: number; active: boolean; bracketAfter: boolean; delimBottom: number; hadDelim: number }[] = [];
  let pos = 0;
  const n = src.length;
  const itemHtml = (it: Item): string => (it.kind === 'delim' ? it.d.before.join('') + escapeHtml(it.d.text) + it.d.after.join('') : it.html);
  const pushText = (s: string) => {
    const last = items[items.length - 1];
    if (last && last.kind === 'text') last.html += s;
    else items.push({ kind: 'text', html: s });
  };
  const parseLinkDest = (s: string, i: number): { dest: string; end: number } | null => {
    if (s[i] === '<') {
      let j = i + 1;
      while (j < s.length) {
        if (s[j] === '\\') j += 2;
        else if (s[j] === '>') return { dest: s.slice(i + 1, j), end: j + 1 };
        else if (s[j] === '<' || s[j] === '\n') return null;
        else j++;
      }
      return null;
    }
    let depth = 0;
    let j = i;
    while (j < s.length) {
      const c = s[j]!;
      if (c === '\\' && j + 1 < s.length && isPunct(s[j + 1]!)) j += 2;
      else if (c === '(') {
        depth++;
        if (depth > 32) return null;
        j++;
      } else if (c === ')') {
        if (depth === 0) break;
        depth--;
        j++;
      } else if (/[\s\u0000-\u001f\u007f]/.test(c)) break;
      else j++;
    }
    if (depth !== 0) return null;
    return { dest: s.slice(i, j), end: j };
  };
  const parseTitle = (s: string, i: number): { title: string; end: number } | null => {
    const q = s[i];
    const close = q === '(' ? ')' : q;
    if (q !== '"' && q !== "'" && q !== '(') return null;
    let j = i + 1;
    while (j < s.length) {
      if (s[j] === '\\') j += 2;
      else if (s[j] === close) return { title: s.slice(i + 1, j), end: j + 1 };
      else if (q === '(' && s[j] === '(') return null;
      else j++;
    }
    return null;
  };
  const scanDelims = (ch: string): { count: number; canOpen: boolean; canClose: boolean } => {
    let c = 0;
    while (src[pos + c] === ch) c++;
    const before = pos === 0 ? '' : (Array.from(src.slice(Math.max(0, pos - 2), pos)).pop() ?? '');
    const after = pos + c >= src.length ? '' : String.fromCodePoint(src.codePointAt(pos + c)!);
    const afterSpace = isSpace(after);
    const afterPunct = isPunct(after);
    const beforeSpace = isSpace(before);
    const beforePunct = isPunct(before);
    const left = !afterSpace && (!afterPunct || beforeSpace || beforePunct);
    const right = !beforeSpace && (!beforePunct || afterSpace || afterPunct);
    if (ch === '_') return { count: c, canOpen: left && (!right || beforePunct), canClose: right && (!left || afterPunct) };
    return { count: c, canOpen: left, canClose: right };
  };
  /** 強調・太字・取り消し線の対応づけ（CommonMark の「delimiter run」の手順。連結リストで、全体で線形に近い計算量）。 */
  const processEmphasis = (list: Delim[]) => {
    for (let k = 0; k < list.length; k++) {
      list[k]!.prev = list[k - 1] ?? null;
      list[k]!.next = list[k + 1] ?? null;
    }
    const unlink = (d: Delim) => {
      if (d.prev) d.prev.next = d.next;
      if (d.next) d.next.prev = d.prev;
      if (head === d) head = d.next;
    };
    let head: Delim | null = list[0] ?? null;
    const openersBottom = new Map<string, Delim | null>();
    let closer: Delim | null = head;
    while (closer) {
      if (!closer.canClose) {
        closer = closer.next;
        continue;
      }
      const key = `${closer.ch}${closer.canOpen ? 1 : 0}${closer.origCount % 3}`;
      const limit = openersBottom.has(key) ? openersBottom.get(key)! : undefined;
      let opener: Delim | null = closer.prev;
      let found = false;
      while (opener && opener !== limit) {
        if (opener.ch === closer.ch && opener.canOpen) {
          const odd = (opener.canClose || closer.canOpen) && (opener.origCount + closer.origCount) % 3 === 0 && !(opener.origCount % 3 === 0 && closer.origCount % 3 === 0);
          if (!odd) {
            found = true;
            break;
          }
        }
        opener = opener.prev;
      }
      if (!found || !opener) {
        openersBottom.set(key, closer.prev);
        const oldCloser: Delim = closer;
        closer = closer.next;
        if (!oldCloser.canOpen) unlink(oldCloser);
        continue;
      }
      const tilde = closer.ch === '~';
      const use = tilde ? 2 : closer.count >= 2 && opener.count >= 2 ? 2 : 1;
      const tagOpen = tilde ? '<s>' : use === 2 ? '<strong>' : '<em>';
      const tagClose = tilde ? '</s>' : use === 2 ? '</strong>' : '</em>';
      opener.count -= use;
      closer.count -= use;
      opener.text = opener.text.slice(0, opener.count);
      closer.text = closer.text.slice(use);
      opener.after.unshift(tagOpen);
      closer.before.push(tagClose);
      // 間の区切りは、対応づけられないので取り除く
      for (let x = opener.next; x && x !== closer; ) {
        const nx: Delim | null = x.next;
        unlink(x);
        x = nx;
      }
      if (opener.count === 0) unlink(opener);
      if (closer.count === 0) {
        const nx: Delim | null = closer.next;
        unlink(closer);
        closer = nx;
      }
    }
  };
  const text = src;
  let tickRuns: Map<number, number[]> | null = null; // バッククォートの列の長さ → 開始位置（昇順）
  const tickCursor = new Map<number, number>();
  while (pos < n) {
    const c = text[pos]!;
    switch (c) {
      case '\n': {
        // 直前の空白を見て、ハードブレークかソフトブレークか
        const last = items[items.length - 1];
        let hard = false;
        if (last && last.kind === 'text') {
          let e = last.html.length;
          while (e > 0 && last.html.charCodeAt(e - 1) === 32) e--;
          hard = last.html.length - e >= 2;
          if (e !== last.html.length) last.html = last.html.slice(0, e);
        }
        pos++;
        while (text[pos] === ' ') pos++;
        items.push({ kind: 'open', html: hard || ctx.o.breaks ? '<br />\n' : '\n' }); // 結合されない項目にする（長い文字列のコピーを避ける）
        break;
      }
      case '\\': {
        const nx = text[pos + 1];
        if (nx === '\n') {
          items.push({ kind: 'open', html: '<br />\n' });
          pos += 2;
          while (text[pos] === ' ') pos++;
        } else if (nx !== undefined && isPunct(nx) && nx.charCodeAt(0) < 128) {
          pushText(escapeHtml(nx));
          pos += 2;
        } else {
          pushText('\\');
          pos++;
        }
        break;
      }
      case '`': {
        let ticks = 0;
        while (text[pos + ticks] === '`') ticks++;
        // 閉じる側（同じ長さのバッククォートの列）を、列の位置の索引から探す。
        // 毎回正規表現で先を走査すると、閉じない列が多い入力で O(n^2) になる
        if (!tickRuns) {
          tickRuns = new Map();
          for (let i = 0; i < n; ) {
            if (text[i] !== '`') { i++; continue; }
            let j = i;
            while (text[j] === '`') j++;
            const list = tickRuns.get(j - i);
            if (list) list.push(i);
            else tickRuns.set(j - i, [i]);
            i = j;
          }
        }
        const runs = tickRuns.get(ticks) ?? [];
        let cur = tickCursor.get(ticks) ?? 0;
        while (cur < runs.length && runs[cur]! < pos + ticks) cur++; // pos は増える一方なので、索引の読み位置も戻らない
        tickCursor.set(ticks, cur);
        const m = cur < runs.length ? { index: runs[cur]! } : null;
        if (!m) {
          pushText('`'.repeat(ticks));
          pos += ticks;
        } else {
          let code = text.slice(pos + ticks, m.index).replace(/\n/g, ' ');
          if (/^ .* $/s.test(code) && /[^ ]/.test(code)) code = code.slice(1, -1);
          items.push({ kind: 'text', html: `<code>${escapeHtml(code)}</code>` });
          pos = m.index + ticks;
        }
        break;
      }
      case '*': case '_': case '~': {
        if (c === '~' && !ctx.o.strikethrough) {
          pushText('~');
          pos++;
          break;
        }
        const s = scanDelims(c);
        if (c === '~') {
          // 2 文字ずつの区切りにする（奇数なら先頭の 1 文字は文字として残す）。1 文字だけの ~ は文字
          let cnt = s.count;
          if (cnt < 2) {
            pushText('~');
            pos += cnt;
            break;
          }
          if (cnt % 2) {
            pushText('~');
            cnt--;
          }
          for (let k = 0; k < cnt; k += 2) {
            const d: Delim = { ch: '~', count: 2, origCount: 2, canOpen: s.canOpen, canClose: s.canClose, text: '~~', before: [], after: [], prev: null, next: null };
            delims.push(d);
            items.push({ kind: 'delim', d });
          }
          pos += s.count;
          break;
        }
        const d: Delim = { ch: c, count: s.count, origCount: s.count, canOpen: s.canOpen, canClose: s.canClose, text: c.repeat(s.count), before: [], after: [], prev: null, next: null };
        delims.push(d);
        items.push({ kind: 'delim', d });
        pos += s.count;
        break;
      }
      case '[': {
        brackets.push({ image: false, start: pos, itemIndex: items.length, active: true, bracketAfter: false, delimBottom: delims.length, hadDelim: 0 });
        items.push({ kind: 'bracket', html: '[' });
        pos++;
        break;
      }
      case '!': {
        if (text[pos + 1] === '[') {
          brackets.push({ image: true, start: pos, itemIndex: items.length, active: true, bracketAfter: false, delimBottom: delims.length, hadDelim: 0 });
          items.push({ kind: 'bracket', html: '![' });
          pos += 2;
        } else {
          pushText('!');
          pos++;
        }
        break;
      }
      case ']': {
        pos++;
        const op = brackets.pop();
        if (!op) {
          pushText(']');
          break;
        }
        if (!op.active) {
          pushText(']');
          break;
        }
        let dest: string | null = null;
        let title: string | null = null;
        let after = pos;
        // インラインリンク ( dest "title" )
        if (text[pos] === '(') {
          let j = pos + 1;
          while (/[ \t\n]/.test(text[j] ?? '')) j++;
          let d: { dest: string; end: number } | null = null;
          if (text[j] === ')') d = { dest: '', end: j };
          else d = parseLinkDest(text, j);
          if (d) {
            j = d.end;
            let k = j;
            while (/[ \t\n]/.test(text[k] ?? '')) k++;
            let t: { title: string; end: number } | null = null;
            if (k > j) t = parseTitle(text, k);
            if (t) {
              j = t.end;
              while (/[ \t\n]/.test(text[j] ?? '')) j++;
            } else j = k;
            if (text[j] === ')') {
              dest = d.dest;
              title = t ? t.title : null;
              after = j + 1;
            }
          }
        }
        if (dest === null) {
          // 参照リンク [text][label] / [label][] / [label]
          const rest = text.slice(pos);
          const full = /^\[((?:[^\\\[\]]|\\.){0,999})\]/.exec(rest);
          const labelText = text.slice(op.start + (op.image ? 2 : 1), pos - 1);
          let label = '';
          if (full && full[1]!.trim() !== '') {
            label = full[1]!;
            after = pos + full[0].length;
          } else if (full && full[1] === '') {
            label = labelText;
            after = pos + full[0].length;
          } else label = labelText;
          const ref = ctx.refs.get(normalizeRef(label));
          if (ref && label.trim() !== '' && !/[\[\]]/.test(label.replace(/\\./g, ''))) {
            dest = ref.href;
            title = ref.title;
            if (!full) after = pos;
          }
        }
        if (dest === null) {
          pushText(']');
          break;
        }
        // 内側の強調を処理してから、[ のあとの項目をリンク・画像の中身として取り出す
        processEmphasis(delims.splice(op.delimBottom));
        const innerItems = items.splice(op.itemIndex + 1);
        const innerHtml = innerItems.map(itemHtml).join('');
        const href = unescapeAll(dest);
        const ttl = title === null ? '' : ` title="${escapeHtml(unescapeAll(title))}"`;
        const safe = validateUrl(href);
        items.pop(); // 先頭の '[' / '![' を取り除く
        if (op.image) {
          const alt = innerHtml.replace(/<[^>]*>/g, '');
          items.push({ kind: 'text', html: safe ? `<img src="${escapeHtml(encodeUrl(href))}" alt="${alt}"${ttl} />` : `<img src="" alt="${alt}"${ttl} />` });
        } else {
          items.push({ kind: 'text', html: safe ? `<a href="${escapeHtml(encodeUrl(href))}"${ttl}>${innerHtml}</a>` : `<a href=""${ttl}>${innerHtml}</a>` });
          for (const b of brackets) if (!b.image) b.active = false; // リンクの中にリンクは作れない
        }
        pos = after;
        break;
      }
      case '<': {
        const rest = text.slice(pos);
        let m: RegExpExecArray | null;
        if ((m = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^\s<>]*)>/.exec(rest)) && validateUrl(m[1]!)) { // javascript: などの URL は、リンクにしない
          pushText(`<a href="${escapeHtml(encodeUrl(m[1]!))}">${escapeHtml(m[1]!)}</a>`);
          pos += m[0].length;
        } else if ((m = /^<([A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*)>/.exec(rest))) {
          pushText(`<a href="mailto:${escapeHtml(encodeUrl(m[1]!))}">${escapeHtml(m[1]!)}</a>`);
          pos += m[0].length;
        } else if (ctx.o.html && (m = /^<(?:\/?[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][\w:.-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?|!--(?!>|->)[\s\S]*?--)>/.exec(rest))) {
          items.push({ kind: 'text', html: m[0] });
          pos += m[0].length;
        } else {
          pushText('&lt;');
          pos++;
        }
        break;
      }
      case '&': {
        const m = /^&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/.exec(text.slice(pos));
        if (m) {
          pushText(escapeHtml(decodeEntity(m[0])));
          pos += m[0].length;
        } else {
          pushText('&amp;');
          pos++;
        }
        break;
      }
      case '>': pushText('&gt;'); pos++; break;
      case '"': pushText('&quot;'); pos++; break;
      default: {
        let j = pos + 1;
        while (j < n && !'\n\\`*_~[]!<&>"'.includes(text[j]!)) j++;
        pushText(escapeHtml(text.slice(pos, j)));
        pos = j;
      }
    }
  }
  processEmphasis(delims);
  return items.map(itemHtml).join('');
};

// ---------------------------------------------------------------- 出力
const render = (p: Parsed, o: Required<MarkdownOptions>): string => {
  const ctx: InlineCtx = { refs: p.refs, o };
  const out: string[] = [];
  const inline = (s: string) => renderInline(s, ctx);
  const walk = (b: Block, tight: boolean): void => {
    switch (b.type) {
      case 'document':
        for (const c of b.children) if (!c.hidden) walk(c, false);
        break;
      case 'paragraph':
        if (b.hidden || (b.content === '' && b.lines.length === 0)) break;
        if (tight) out.push(inline(b.content));
        else out.push(`<p>${inline(b.content)}</p>\n`);
        break;
      case 'heading':
        out.push(`<h${b.level}>${inline(b.content)}</h${b.level}>\n`);
        break;
      case 'thematic_break':
        out.push('<hr />\n');
        break;
      case 'code_block': {
        const lang = b.info.split(/\s+/)[0] ?? '';
        out.push(`<pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ''}>${escapeHtml(b.content)}</code></pre>\n`);
        break;
      }
      case 'html_block':
        out.push(b.content);
        break;
      case 'block_quote':
        out.push(b.children.every((c) => c.hidden) ? '<blockquote></blockquote>\n' : '<blockquote>\n');
        if (!b.children.every((c) => c.hidden)) {
          for (const c of b.children) if (!c.hidden) walk(c, false);
          out.push('</blockquote>\n');
        }
        break;
      case 'list': {
        const d = b.listData!;
        const tag = d.type === 'bullet' ? 'ul' : 'ol';
        out.push(`<${tag}${d.type === 'ordered' && d.start !== 1 ? ` start="${d.start}"` : ''}>\n`);
        for (const item of b.children) {
          out.push('<li>');
          const kids = item.children.filter((c) => !c.hidden && !(c.type === 'paragraph' && c.content === '' && c.lines.length === 0));
          kids.forEach((c, i) => {
            // markdown-it と同じ: <li> の直後は、（密な）段落でなければ改行。密な段落のあとに別のブロックが続くなら改行
            if (i === 0 && !(d.tight && c.type === 'paragraph')) out.push('\n');
            if (i > 0 && d.tight && kids[i - 1]!.type === 'paragraph' && c.type !== 'code_block' && c.type !== 'html_block') out.push('\n');
            if (d.tight && c.type === 'paragraph') out.push(inline(c.content));
            else walk(c, d.tight);
          });
          const lastIsTightPara = d.tight && kids.length > 0 && kids[kids.length - 1]!.type === 'paragraph';
          out.push(kids.length === 0 ? '</li>\n' : lastIsTightPara ? '</li>\n' : '</li>\n');
        }
        out.push(`</${tag}>\n`);
        break;
      }
      case 'table': {
        const al = (i: number) => (b.align[i] ? ` style="text-align:${b.align[i]}"` : '');
        out.push('<table>\n<thead>\n<tr>\n');
        b.header.forEach((h, i) => out.push(`<th${al(i)}>${inline(h)}</th>\n`));
        out.push('</tr>\n</thead>\n');
        if (b.rows.length) {
          out.push('<tbody>\n');
          for (const r of b.rows) {
            out.push('<tr>\n');
            r.forEach((c, i) => out.push(`<td${al(i)}>${inline(c)}</td>\n`));
            out.push('</tr>\n');
          }
          out.push('</tbody>\n');
        }
        out.push('</table>\n');
        break;
      }
      default:
        break;
    }
  };
  walk(p.doc, false);
  return out.join('');
};

/** Markdown を HTML にする。生の HTML は既定で文字として表示し、javascript: などの URL は無効にする。 */
export const markdownToHtml = (markdown: string, options: MarkdownOptions = {}): string => {
  const o: Required<MarkdownOptions> = { html: false, tables: true, strikethrough: true, breaks: false, maxLength: 5_000_000, maxDepth: 100, ...options };
  if (markdown.length > o.maxLength) throw new RangeError(`入力が大きすぎます（${markdown.length} > ${o.maxLength} 文字）`);
  return render(parseBlocks(markdown, o), o);
};
