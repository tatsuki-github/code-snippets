// 利用者が書いた HTML（リッチテキストの投稿・メール本文・CMS の入力）を、許可した要素と属性だけに絞る。DOM を使わないのでサーバーでも動く。
// - 許可していない要素は外して中の文字だけ残す。script / style / iframe / svg などは中身ごと消す
// - 属性は要素ごとの許可リストだけ。on*（イベント）・style・id・name は既定で落とす（XSS・DOM clobbering 対策）
// - href / src は実体参照・制御文字を解いてからスキームを確かめる（javascript: / data: / vbscript: を拒否）
// - 閉じ忘れは閉じ、余分な閉じタグは捨てる。出力の属性値・文字はすべてエスケープし直す
// 表示側で innerHTML に入れる前に通す。完全な HTML パーサーではないので、許可する要素は必要な最小限にする。

export type SanitizeOptions = {
  /** 要素 → 許可する属性。'*' は全要素共通 */
  allowed?: Record<string, string[]>;
  /** 許可するスキーム（相対 URL・# は常に可） */
  schemes?: string[];
  /** img の src に data:image/(png|gif|jpeg|webp) を許すか */
  allowDataImages?: boolean;
  /** a に付ける rel（外部リンクの tabnabbing・SEO スパム対策） */
  linkRel?: string;
  /** 出力の最大文字数（超えたら切って閉じる） */
  maxLength?: number;
};

export const DEFAULT_ALLOWED: Record<string, string[]> = {
  '*': ['title', 'lang', 'dir'],
  a: ['href', 'target'],
  img: ['src', 'alt', 'width', 'height'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan', 'scope'],
  ol: ['start', 'reversed'],
  ...Object.fromEntries(
    'p br b strong i em u s del ins mark small sub sup ul li blockquote code pre h1 h2 h3 h4 h5 h6 hr table thead tbody tfoot tr caption span div figure figcaption'
      .split(' ')
      .map((t) => [t, []]),
  ),
};

const VOID = new Set(['br', 'hr', 'img', 'wbr']);
/** 中身ごと消す要素（中が文字でもスクリプト・スタイル・別の文書として解釈されるもの） */
const DROP = new Set([
  'script',
  'style',
  'iframe',
  'frame',
  'frameset',
  'object',
  'embed',
  'applet',
  'noscript',
  'noembed',
  'noframes',
  'template',
  'svg',
  'math',
  'xmp',
  'plaintext',
  'textarea',
  'select',
  'title',
  'head',
  'base',
  'link',
  'meta',
  'form',
]);
const URL_ATTRS = new Set(['href', 'src', 'cite', 'action', 'formaction', 'poster', 'background', 'xlink:href']);

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  colon: ':',
  tab: '\t',
  newline: '\n',
  copy: '©',
  reg: '®',
  yen: '¥',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lpar: '(',
  rpar: ')',
  sol: '/',
  bsol: '\\',
  num: '#',
  period: '.',
  comma: ',',
};

/** 実体参照を解く（&#x6A; / &#106; / &colon; など。; の無い数値参照も解く: ブラウザと同じく javascript&#58 を : と読む） */
export function decodeEntities(s: string) {
  return s.replace(/&(?:#[xX]([0-9a-fA-F]{1,6});?|#(\d{1,7});?|([A-Za-z][A-Za-z0-9]{1,31});)/g, (m, hex: string, dec: string, name: string) => {
    if (hex || dec) {
      const cp = parseInt(hex ?? dec, hex ? 16 : 10);
      return cp > 0 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : '�';
    }
    return NAMED[name.toLowerCase()] ?? m;
  });
}
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => escText(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function isSafeUrl(raw: string, opts: { schemes?: string[]; allowDataImages?: boolean } = {}) {
  // 制御文字・空白を除き、実体参照を解いてから判定する（"java\tscript:"・"&#106;avascript:" 対策）
  const v = decodeEntities(raw).replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '');
  const m = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(v);
  const schemes = opts.schemes ?? ['http', 'https', 'mailto', 'tel'];
  // 相対 URL・# は可。//host（\\host も同じ）はプロトコル相対なので https を許すときだけ
  if (!m) return !/^[/\\]{2}/.test(v) || schemes.includes('https');
  const scheme = m[1]!.toLowerCase();
  if (scheme === 'data') return !!opts.allowDataImages && /^data:image\/(png|gif|jpeg|webp);base64,[A-Za-z0-9+/=]+$/i.test(v);
  return schemes.includes(scheme);
}

type Attr = { name: string; value: string };

function parseAttrs(src: string): Attr[] {
  const out: Attr[] = [];
  let i = 0;
  while (i < src.length) {
    while (i < src.length && /[\s/]/.test(src[i]!)) i++;
    if (i >= src.length) break;
    let name = '';
    while (i < src.length && !/[\s"'>/=]/.test(src[i]!)) name += src[i++];
    if (!name) {
      i++;
      continue;
    }
    while (i < src.length && /\s/.test(src[i]!)) i++;
    let value = '';
    if (src[i] === '=') {
      i++;
      while (i < src.length && /\s/.test(src[i]!)) i++;
      const q = src[i];
      if (q === '"' || q === "'") {
        const end = src.indexOf(q, i + 1);
        value = src.slice(i + 1, end < 0 ? src.length : end);
        i = end < 0 ? src.length : end + 1;
      } else {
        while (i < src.length && !/\s/.test(src[i]!)) value += src[i++];
      }
    }
    out.push({ name: name.toLowerCase(), value: decodeEntities(value) });
  }
  return out;
}

/** タグの終わり（引用符の中の > は飛ばす） */
function tagEnd(html: string, from: number) {
  let q: string | null = null;
  for (let i = from; i < html.length; i++) {
    const c = html[i]!;
    if (q) {
      if (c === q) q = null;
    } else if (c === '"' || c === "'") {
      // 属性値の先頭の引用符だけを数える（= の直後）
      if (/=\s*$/.test(html.slice(Math.max(from, i - 8), i))) q = c;
    } else if (c === '>') return i;
  }
  return -1;
}

export function sanitizeHtml(html: string, opts: SanitizeOptions = {}): string {
  const allowed = opts.allowed ?? DEFAULT_ALLOWED;
  const common = new Set(allowed['*'] ?? []);
  const rel = opts.linkRel ?? 'noopener noreferrer nofollow';
  const max = opts.maxLength ?? Infinity;
  const out: string[] = [];
  let len = 0;
  const stack: string[] = [];
  const emit = (s: string) => {
    out.push(s);
    len += s.length;
  };
  let i = 0;
  while (i < html.length && len < max) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      emit(escText(decodeEntities(html.slice(i))));
      break;
    }
    if (lt > i) emit(escText(decodeEntities(html.slice(i, lt))));
    i = lt;
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const m = /^<(\/?)([A-Za-z][A-Za-z0-9:-]*)/.exec(html.slice(i, i + 64));
    if (!m) {
      if (html[i + 1] === '!' || html[i + 1] === '?' || (html[i + 1] === '/' && html[i + 2] !== undefined)) {
        // <!DOCTYPE> / <?xml ?> / </3> などは捨てる
        const end = html.indexOf('>', i);
        i = end < 0 ? html.length : end + 1;
      } else {
        emit('&lt;');
        i++;
      }
      continue;
    }
    const closing = m[1] === '/';
    const name = m[2]!.toLowerCase();
    const end = tagEnd(html, i + m[0].length);
    if (end < 0) break; // 閉じていないタグ以降は捨てる
    const attrSrc = html.slice(i + m[0].length, end);
    i = end + 1;
    if (!closing && DROP.has(name)) {
      if (!/\/\s*$/.test(attrSrc)) {
        const close = new RegExp(`</${name}\\s*>`, 'i').exec(html.slice(i));
        i = close ? i + close.index + close[0].length : html.length;
      }
      continue;
    }
    if (!(name in allowed)) continue; // 許可していない要素: タグだけ外す
    if (closing) {
      const at = stack.lastIndexOf(name);
      if (at < 0) continue;
      while (stack.length > at) emit(`</${stack.pop()}>`);
      continue;
    }
    const keep = new Set([...common, ...(allowed[name] ?? [])]);
    const attrs: string[] = [];
    const seen = new Set<string>();
    for (const a of parseAttrs(attrSrc)) {
      if (seen.has(a.name) || !keep.has(a.name) || a.name.startsWith('on')) continue;
      seen.add(a.name);
      if (URL_ATTRS.has(a.name) && !isSafeUrl(a.value, { schemes: opts.schemes, allowDataImages: name === 'img' && opts.allowDataImages })) continue;
      if (name === 'a' && a.name === 'target') {
        if (a.value !== '_blank') continue;
      }
      if (/^(width|height|colspan|rowspan|start)$/.test(a.name) && !/^\d{1,4}$/.test(a.value)) continue;
      attrs.push(` ${a.name}="${escAttr(a.value)}"`);
    }
    if (name === 'a' && attrs.some((x) => x.startsWith(' href=')) && rel) attrs.push(` rel="${escAttr(rel)}"`);
    if (name === 'img' && !attrs.some((x) => x.startsWith(' src='))) continue; // src の無い img は出さない
    emit(`<${name}${attrs.join('')}>`);
    if (!VOID.has(name)) stack.push(name);
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  const s = out.join('');
  if (len <= max) return s;
  // 長さ超過: タグの途中で切らないように最後のタグの前まで戻し、もう一度通して閉じタグを補う（出力は通し直しても変わらない）
  const cut = s.slice(0, max);
  return sanitizeHtml(cut.lastIndexOf('<') > cut.lastIndexOf('>') ? cut.slice(0, cut.lastIndexOf('<')) : cut, { ...opts, maxLength: Infinity });
}

/** タグをすべて外した文字だけ（通知文・検索用の本文・要約の入力） */
export function stripTags(html: string) {
  return sanitizeHtml(html, { allowed: {} }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
