/**
 * 外部から受け取る XML（請求書・API の応答・エクスポート）を安全に読むための小さな XML パーサーと、書き出しの補助。依存なし。
 * - parseXml: 要素の木（名前空間の接頭辞は分けて持ち、name は接頭辞なしの名前、ns は解決した名前空間 URI）にする。
 *     DOCTYPE・ENTITY（XXE や entity 展開爆弾の入口）は拒否、定義済みの 5 つと数値参照だけ展開。サイズ・深さ・ノード数の上限つき。スタックで読むので深い入れ子でも再帰しない
 * - child / children / pick / textOf: 接頭辞を気にせずローカル名でたどる（'AccountingSupplierParty/Party/PartyName/Name' のようなパス）
 * - escapeXml / tag: 書き出し（属性と本文のエスケープ、制御文字の除去）
 * strictNamespaces は未宣言の接頭辞と名前空間展開後の重複属性を拒否する。preserveText は要素の空白を保持する。
 * XSD や XPath は扱わない。形式が崩れた入力は XmlError。
 */
export type XmlNode = { name: string; prefix: string; ns: string; attrs: Record<string, string>; children: XmlNode[]; text: string };
export class XmlError extends Error { constructor(message: string, readonly pos: number) { super(`${message} (位置 ${pos})`); this.name = 'XmlError'; } }

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decode(s: string, pos: number): string {
  if (/&(?!(?:#x[0-9a-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z0-9]*);)/.test(s)) throw new XmlError('& が実体参照になっていません', pos);
  return s.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[A-Za-z][A-Za-z0-9]*);/g, (m, e: string) => {
    if (e[0] === '#') { const cp = e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); if (!(cp === 9 || cp === 10 || cp === 13 || (cp >= 32 && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff)))) throw new XmlError(`不正な文字参照 ${m}`, pos); return String.fromCodePoint(cp); }
    if (!Object.hasOwn(ENT, e)) throw new XmlError(`未定義の実体参照 ${m}`, pos);
    return ENT[e]!;
  });
}
const NAME = /[A-Za-z_][\w.\-]*(?::[A-Za-z_][\w.\-]*)?/y;

const XML_NS = 'http://www.w3.org/XML/1998/namespace';
const XMLNS_NS = 'http://www.w3.org/2000/xmlns/';

export function parseXml(input: string, o: {
  maxBytes?: number; maxDepth?: number; maxNodes?: number; strictNamespaces?: boolean; preserveText?: boolean;
} = {}): XmlNode {
  const maxBytes = o.maxBytes ?? 5_000_000, maxDepth = o.maxDepth ?? 100, maxNodes = o.maxNodes ?? 200_000;
  // UTF-16 のコード単位数は UTF-8 バイト数以下。巨大入力を先に落とし、境界付近だけ実バイト数を数える。
  if (input.length > maxBytes || (input.length * 3 > maxBytes && new TextEncoder().encode(input).byteLength > maxBytes)) {
    throw new XmlError('XML が大きすぎます', 0);
  }
  const s = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  let i = 0, nodes = 0; let root: XmlNode | null = null;
  const stack: { node: XmlNode; scope: Record<string, string>; text: string[] }[] = [];
  const scopeOf = () => stack[stack.length - 1]?.scope ?? { xml: XML_NS };
  while (i < s.length) {
    if (s[i] !== '<') {
      const j = s.indexOf('<', i); const end = j === -1 ? s.length : j; const t = s.slice(i, end);
      if (stack.length) stack[stack.length - 1]!.text.push(decode(t, i)); else if (t.trim()) throw new XmlError('ルートの外に文字があります', i);
      i = end; continue;
    }
    if (s.startsWith('<!--', i)) { const j = s.indexOf('-->', i + 4); if (j === -1) throw new XmlError('コメントが閉じていません', i); i = j + 3; continue; }
    if (s.startsWith('<![CDATA[', i)) { const j = s.indexOf(']]>', i + 9); if (j === -1 || !stack.length) throw new XmlError('CDATA が不正です', i); stack[stack.length - 1]!.text.push(s.slice(i + 9, j)); i = j + 3; continue; }
    if (s.startsWith('<?', i)) { const j = s.indexOf('?>', i + 2); if (j === -1) throw new XmlError('処理命令が閉じていません', i); i = j + 2; continue; }
    if (s.startsWith('<!', i)) throw new XmlError('DOCTYPE・ENTITY は受け付けません', i);
    if (s[i + 1] === '/') {
      const j = s.indexOf('>', i); if (j === -1) throw new XmlError('終了タグが閉じていません', i);
      const top = stack.pop(); const nm = s.slice(i + 2, j).trim();
      if (!top || (top.node.prefix ? `${top.node.prefix}:${top.node.name}` : top.node.name) !== nm) throw new XmlError(`終了タグが対応していません: ${nm.slice(0, 40)}`, i);
      const text = top.text.join('');
      top.node.text = o.preserveText ? text : text.trim();
      i = j + 1;
      continue;
    }
    // 開始タグ
    if (++nodes > maxNodes) throw new XmlError('要素が多すぎます', i);
    if (stack.length >= maxDepth) throw new XmlError('入れ子が深すぎます', i);
    NAME.lastIndex = i + 1; const m = NAME.exec(s); if (!m) throw new XmlError('要素名が不正です', i);
    const qn = m[0]; let p = NAME.lastIndex; const attrs: Record<string, string> = {};
    for (;;) {
      const before = p;
      while (p < s.length && /\s/.test(s[p]!)) p++;
      if (s[p] === '>' || (s[p] === '/' && s[p + 1] === '>')) break;
      if (p === before) throw new XmlError('属性の前に空白がありません', p);
      NAME.lastIndex = p; const a = NAME.exec(s); if (!a) throw new XmlError('属性名が不正です', p);
      p = NAME.lastIndex; while (/\s/.test(s[p] ?? '')) p++;
      if (s[p] !== '=') throw new XmlError('属性に = がありません', p); p++;
      while (/\s/.test(s[p] ?? '')) p++;
      const q = s[p]; if (q !== '"' && q !== "'") throw new XmlError('属性値が引用符で囲まれていません', p);
      const e = s.indexOf(q, p + 1); if (e === -1) throw new XmlError('属性値が閉じていません', p);
      if (Object.hasOwn(attrs, a[0])) throw new XmlError(`属性が重複しています: ${a[0]}`, p);
      const value = s.slice(p + 1, e);
      if (value.includes('<')) throw new XmlError('属性値に未エスケープの < があります', p);
      Object.defineProperty(attrs, a[0], { value: decode(value, p), enumerable: true, configurable: true, writable: true });
      p = e + 1;
    }
    const selfClose = s[p] === '/'; const colon = qn.indexOf(':');
    const prefix = colon === -1 ? '' : qn.slice(0, colon); const name = colon === -1 ? qn : qn.slice(colon + 1);
    const scope: Record<string, string> = Object.assign(Object.create(null), scopeOf());
    for (const [key, value] of Object.entries(attrs)) {
      if (key !== 'xmlns' && !key.startsWith('xmlns:')) continue;
      const declared = key === 'xmlns' ? '' : key.slice(6);
      if (o.strictNamespaces && (declared === 'xmlns' || value === XMLNS_NS ||
          (declared === 'xml') !== (value === XML_NS) || (declared && !value))) {
        throw new XmlError('名前空間宣言が不正です', i);
      }
      scope[declared] = value;
    }
    if (o.strictNamespaces) {
      if (prefix && !scope[prefix]) throw new XmlError('要素の接頭辞が宣言されていません', i);
      const expanded = new Set<string>();
      for (const key of Object.keys(attrs)) {
        if (key === 'xmlns' || key.startsWith('xmlns:')) continue;
        const colon = key.indexOf(':');
        const attrPrefix = colon === -1 ? '' : key.slice(0, colon);
        if (attrPrefix && !scope[attrPrefix]) throw new XmlError('属性の接頭辞が宣言されていません', i);
        const identity = JSON.stringify([attrPrefix ? scope[attrPrefix] : '', key.slice(colon + 1)]);
        if (expanded.has(identity)) throw new XmlError('展開した属性名が重複しています', i);
        expanded.add(identity);
      }
    }
    const node: XmlNode = { name, prefix, ns: scope[prefix] ?? '', attrs, children: [], text: '' };
    if (stack.length) stack[stack.length - 1]!.node.children.push(node); else if (root) throw new XmlError('ルートが複数あります', i); else root = node;
    i = p + (selfClose ? 2 : 1);
    if (!selfClose) stack.push({ node, scope, text: [] });
  }
  if (stack.length) throw new XmlError('閉じていない要素があります', s.length);
  if (!root) throw new XmlError('要素がありません', 0);
  return root;
}

export const children = (n: XmlNode | undefined, name: string): XmlNode[] => (n ? n.children.filter((c) => c.name === name) : []);
export const child = (n: XmlNode | undefined, name: string): XmlNode | undefined => n?.children.find((c) => c.name === name);
/** 'A/B/C' のようにローカル名でたどり、最初に見つかった要素を返す。 */
export function pick(n: XmlNode | undefined, path: string): XmlNode | undefined { let cur = n; for (const part of path.split('/')) { cur = child(cur, part); if (!cur) return undefined; } return cur; }
export const textOf = (n: XmlNode | undefined, path: string): string | undefined => { const x = pick(n, path); return x ? x.text : undefined; };

const BAD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g; // XML 1.0 で使えない文字
export const escapeXml = (s: string): string => s.replace(BAD, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
/** tag('cbc:ID', { schemeID: '0188' }, '123') / tag('cac:Party', {}, [子の文字列...])。undefined の子は無視。 */
export function tag(name: string, attrs: Record<string, string | undefined> = {}, content: string | readonly (string | undefined)[] = ''): string {
  if (!/^[A-Za-z_][\w.\-]*(?::[A-Za-z_][\w.\-]*)?$/.test(name)) throw new RangeError(`invalid tag name: ${name}`);
  const a = Object.entries(attrs).filter(([, v]) => v !== undefined).map(([k, v]) => ` ${k}="${escapeXml(v!)}"`).join('');
  const body = typeof content === 'string' ? escapeXml(content) : content.filter((x) => x !== undefined).join('');
  return body === '' ? `<${name}${a}/>` : `<${name}${a}>${body}</${name}>`;
}
