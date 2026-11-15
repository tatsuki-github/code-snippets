// XML ⇄ JSON の変換（xmltodict と同じ流儀: 属性は @名前、本文は #text、同名の子が複数なら配列）。安全な XML パーサー（xmlLite）の上に作る。
import { escapeXml, parseXml, type XmlNode } from './xmlLite';

export type XmlJson = null | string | number | boolean | XmlJson[] | { [key: string]: XmlJson };

export interface XmlToJsonOptions {
  /** 属性名の前に付ける文字（既定 '@'）。 */
  attributePrefix?: string;
  /** 属性や子要素を持つ要素の、本文を入れるキー（既定 '#text'）。 */
  textKey?: string;
  /** 子要素が 1 つでも、常に配列にする要素名（接頭辞つきの名前。例: ['item']）。 */
  alwaysArray?: string[];
  /** 属性も子要素もなく本文もない要素の値（既定 null）。 */
  emptyValue?: null | string;
  /** 値の変換（文字列 → 数・真偽など）。要素の名前・属性名と文字列を受け取る。既定は変換しない（先頭が 0 の ID・電話番号を守るため）。 */
  parseValue?: (value: string, name: string, isAttribute: boolean) => XmlJson;
  /** xmlLite の上限（サイズ・深さ・ノード数）。 */
  limits?: { maxBytes?: number; maxDepth?: number; maxNodes?: number };
}
const setKey = (o: Record<string, XmlJson>, k: string, v: XmlJson): void => {
  Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); // __proto__ という要素名でもプロトタイプを書き換えない
};
const qname = (n: XmlNode): string => (n.prefix ? `${n.prefix}:${n.name}` : n.name);

/** XML 文字列を JSON にする。ルート要素の名前がトップのキー。DOCTYPE・ENTITY は拒否（xmlLite）。 */
export const xmlToJson = (xml: string, options: XmlToJsonOptions = {}): { [key: string]: XmlJson } => {
  const ap = options.attributePrefix ?? '@';
  const tk = options.textKey ?? '#text';
  const always = new Set(options.alwaysArray ?? []);
  const empty = options.emptyValue === undefined ? null : options.emptyValue;
  const pv = options.parseValue;
  const conv = (n: XmlNode): XmlJson => {
    const name = qname(n);
    const attrNames = Object.keys(n.attrs);
    const text = pv ? (n.text === '' ? '' : pv(n.text, name, false)) : n.text;
    if (attrNames.length === 0 && n.children.length === 0) return n.text === '' ? empty : text;
    const o: Record<string, XmlJson> = {};
    for (const a of attrNames) {
      const key = ap + a;
      setKey(o, key, pv ? pv(n.attrs[a]!, a, true) : n.attrs[a]!);
    }
    const order: string[] = [];
    const groups = new Map<string, XmlJson[]>();
    for (const c of n.children) {
      const q = qname(c);
      if (!groups.has(q)) {
        groups.set(q, []);
        order.push(q);
      }
      groups.get(q)!.push(conv(c));
    }
    for (const q of order) {
      if (Object.prototype.hasOwnProperty.call(o, q)) throw new Error(`属性と子要素の名前が重なっています: ${q}（attributePrefix を変えてください）`);
      const g = groups.get(q)!;
      setKey(o, q, g.length > 1 || always.has(q) ? g : g[0]!);
    }
    if (n.text !== '') {
      if (Object.prototype.hasOwnProperty.call(o, tk)) throw new Error(`本文のキーが子要素の名前と重なっています: ${tk}`);
      setKey(o, tk, text);
    }
    return o;
  };
  const root = parseXml(xml, options.limits);
  const out: Record<string, XmlJson> = {};
  setKey(out, qname(root), conv(root));
  return out;
};

export interface JsonToXmlOptions {
  attributePrefix?: string;
  textKey?: string;
  /** 字下げ（スペースの数。0 なら 1 行）。既定 2。 */
  indent?: number;
  /** XML 宣言（<?xml version="1.0" encoding="UTF-8"?>）を付ける（既定 true）。 */
  declaration?: boolean;
}
const NAME = /^[A-Za-z_][\w.-]*(:[A-Za-z_][\w.-]*)?$/;
/** JSON（xmlToJson と同じ形）を XML 文字列にする。名前は XML の名前として検査し、値はエスケープする（制御文字は除く）。トップは 1 つのキー（ルート要素）。 */
export const jsonToXml = (data: { [key: string]: XmlJson }, { attributePrefix = '@', textKey = '#text', indent = 2, declaration = true }: JsonToXmlOptions = {}): string => {
  const keys = Object.keys(data);
  if (keys.length !== 1) throw new Error('トップには、ルート要素となるキーを 1 つだけ指定してください');
  const pad = (d: number) => (indent > 0 ? ' '.repeat(indent * d) : '');
  const nl = indent > 0 ? '\n' : '';
  const text = (v: XmlJson): string => escapeXml(typeof v === 'string' ? v : String(v));
  const check = (name: string, what: string) => {
    if (!NAME.test(name)) throw new Error(`${what}の名前が XML の名前として正しくありません: ${JSON.stringify(name)}`);
  };
  const render = (name: string, v: XmlJson, depth: number): string => {
    check(name, '要素');
    if (Array.isArray(v)) return v.map((x) => render(name, x, depth)).join(nl);
    if (v === null) return `${pad(depth)}<${name}/>`;
    if (typeof v !== 'object') return `${pad(depth)}<${name}>${text(v)}</${name}>`;
    const attrs: string[] = [];
    const kids: string[] = [];
    let body = '';
    for (const [k, val] of Object.entries(v)) {
      if (attributePrefix && k.startsWith(attributePrefix) && k.length > attributePrefix.length) {
        const an = k.slice(attributePrefix.length);
        check(an, '属性');
        if (val !== null && typeof val === 'object') throw new Error(`属性の値は文字列・数・真偽値です: ${k}`);
        attrs.push(` ${an}="${val === null ? '' : text(val)}"`);
      } else if (k === textKey) body = val === null || typeof val === 'object' ? '' : text(val);
      else kids.push(render(k, val, depth + 1));
    }
    const open = `${pad(depth)}<${name}${attrs.join('')}`;
    if (kids.length === 0) return body === '' ? `${open}/>` : `${open}>${body}</${name}>`;
    return `${open}>${body}${nl}${kids.join(nl)}${nl}${pad(depth)}</${name}>`;
  };
  const rootName = keys[0]!;
  const root = data[rootName]!;
  if (Array.isArray(root)) throw new Error('ルート要素は 1 つです（配列にはできません）');
  return (declaration ? `<?xml version="1.0" encoding="UTF-8"?>${nl || ''}` : '') + render(rootName, root, 0) + nl;
};
