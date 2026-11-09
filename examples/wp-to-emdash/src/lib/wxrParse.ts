/**
 * WordPress の WXR（Tools → Export の XML）の読み取り。サイト情報・投稿者・用語（カテゴリ・タグ・独自タクソノミー）・投稿（投稿タイプ・固定ページ・添付ファイル・ナビメニュー項目・ブロック）・
 * カスタムフィールド（PHP のシリアライズ値は展開）・コメントを、依存なしで素のデータにする。移行前の監査・リダイレクトの生成・取り込み後の突き合わせに使う
 * （CMS への取り込みそのものは移行先の取り込み機能が担当する）。
 * - parseWxr: 文字列の XML → Wxr。CDATA・実体参照・名前空間つきの要素を扱う。DOCTYPE の実体宣言は展開しない（XXE / billion laughs 対策）。深さ・サイズに上限
 * - phpUnserialize: PHP の serialize() 形式（a: s: i: d: b: N; O:）の読み取り。s: の長さは UTF-8 のバイト数
 * - rewriteWxrContent: 本文（content:encoded）だけを差し替えた WXR を書き出す（整えた本文を移行先の WXR 取り込みへ渡す）。他の部分は変えない
 * - 日付: wp:post_date_gmt は UTC の ISO 文字列。'0000-00-00 00:00:00' は null。wp:post_date はサイトのタイムゾーンの文字列のまま（localDate）
 * 外部入力なので、壊れた XML・不正な PHP 値は例外か warnings に出し、処理を止めずに続けられる範囲は続ける。
 */
const MAX_XML_BYTES = 300 * 1024 * 1024;
const MAX_DEPTH = 64;

// ---------------- 最小の XML 読み取り ----------------
type XNode = { name: string; attrs: Record<string, string>; children: XNode[]; text: string };
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s: string): string => s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
  if (e[0] === '#') { const n = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isInteger(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m; }
  return ENTITIES[e] ?? m;
});
function parseXml(src: string): XNode {
  if (src.length > MAX_XML_BYTES) throw new RangeError('XML が大きすぎます');
  if (/<!ENTITY/i.test(src)) throw new RangeError('DOCTYPE の実体宣言を含む XML は読みません');
  const root: XNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: XNode[] = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1]!;
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2] !== undefined) {
      if (stack.length < 2 || top.name !== m[2]) throw new RangeError(`XML の閉じタグが対応していません: </${m[2]}>`);
      stack.pop();
    } else if (m[3] !== undefined) {
      const attrs: Record<string, string> = {};
      for (const a of m[4]!.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]!] = decode(a[2] ?? a[3] ?? '');
      const node: XNode = { name: m[3], attrs, children: [], text: '' };
      top.children.push(node);
      if (m[5] !== '/') { if (stack.length >= MAX_DEPTH) throw new RangeError('XML が深すぎます'); stack.push(node); }
    } else if (m[6] !== undefined) top.text += decode(m[6]);
  }
  if (stack.length !== 1) throw new RangeError('XML が途中で終わっています（閉じていない要素があります）');
  return root;
}
const kids = (n: XNode, name: string) => n.children.filter((c) => c.name === name);
const kid = (n: XNode | undefined, name: string) => n?.children.find((c) => c.name === name);
const txt = (n: XNode | undefined, name: string) => kid(n, name)?.text.trim() ?? '';

// ---------------- PHP serialize ----------------
export function isSerialized(s: string): boolean { return /^(?:N;|[bidsaO]:)/.test(s.trim()); }
/** PHP の serialize() を JS の値へ。配列は連番キーなら配列、それ以外はオブジェクト。オブジェクトは { __class, ...props }。壊れた入力は例外。 */
export function phpUnserialize(input: string, limits: { maxDepth?: number; maxItems?: number } = {}): unknown {
  const bytes = new TextEncoder().encode(input);
  const dec = new TextDecoder('utf-8', { fatal: false });
  const maxDepth = limits.maxDepth ?? 32; let budget = limits.maxItems ?? 200_000;
  let p = 0;
  const fail = (msg: string): never => { throw new SyntaxError(`PHP serialize: ${msg} (位置 ${p})`); };
  const readUntil = (ch: number): string => { const s = p; while (p < bytes.length && bytes[p] !== ch) p++; if (p >= bytes.length) fail('途中で終わっています'); return dec.decode(bytes.subarray(s, p)); };
  const expect = (ch: string) => { if (bytes[p] !== ch.charCodeAt(0)) fail(`'${ch}' が必要です`); p++; };
  const int = (s: string) => { if (!/^-?\d+$/.test(s)) fail('整数が不正です'); return Number(s); };
  function value(depth: number): unknown {
    if (depth > maxDepth) fail('入れ子が深すぎます');
    if (--budget < 0) fail('要素が多すぎます');
    const t = String.fromCharCode(bytes[p++] ?? 0);
    if (t === 'N') { expect(';'); return null; }
    if (t === 'b' || t === 'i' || t === 'd') { expect(':'); const s = readUntil(0x3b); p++; if (t === 'b') return s === '1'; if (t === 'i') return int(s); const n = Number(s === 'INF' ? Infinity : s === '-INF' ? -Infinity : s === 'NAN' ? NaN : s); if (Number.isNaN(n) && s !== 'NAN') fail('数値が不正です'); return n; }
    if (t === 's') { expect(':'); const len = int(readUntil(0x3a)); p++; expect('"'); if (len < 0 || p + len > bytes.length) fail('文字列の長さが不正です'); const s = dec.decode(bytes.subarray(p, p + len)); p += len; expect('"'); expect(';'); return s; }
    if (t === 'a' || t === 'O') {
      expect(':'); let cls: string | null = null;
      if (t === 'O') { const nl = int(readUntil(0x3a)); p++; expect('"'); cls = dec.decode(bytes.subarray(p, p + nl)); p += nl; expect('"'); expect(':'); }
      const n = int(readUntil(0x3a)); p++; expect('{');
      if (n < 0 || n > budget) fail('要素数が不正です');
      const entries: [string | number, unknown][] = [];
      for (let i = 0; i < n; i++) { const k = value(depth + 1); if (typeof k !== 'string' && typeof k !== 'number') fail('キーが不正です'); entries.push([k as string | number, value(depth + 1)]); }
      expect('}');
      const isList = t === 'a' && entries.every(([k], i) => k === i);
      if (isList) return entries.map(([, v]) => v);
      const o: Record<string, unknown> = Object.create(null);
      for (const [k, v] of entries) if (k !== '__proto__') o[String(k)] = v;
      return cls ? { __class: cls, ...o } : o;
    }
    return fail(`未対応の型です: ${t}`);
  }
  const v = value(0);
  return v;
}

// ---------------- WXR ----------------
export type WxrComment = { id: number; author: string; email: string; url: string; dateGmt: string | null; content: string; approved: string; parentId: number; type: string; userId: number };
export type WxrTermRef = { domain: string; slug: string; name: string };
export type WxrItem = {
  id: number; type: string; status: string; title: string; link: string; guid: string; slug: string;
  dateGmt: string | null; /** サイトのタイムゾーンの 'YYYY-MM-DD HH:MM:SS'（0000-00-00 は null）。 */ localDate: string | null;
  content: string; excerpt: string; parentId: number; menuOrder: number; author: string; sticky: boolean; hasPassword: boolean; commentStatus: string;
  terms: WxrTermRef[]; meta: Record<string, unknown>; metaAll: [string, unknown][]; attachmentUrl: string | null; comments: WxrComment[];
};
export type WxrTerm = { taxonomy: string; id: number; slug: string; name: string; parent: string; description: string };
export type Wxr = {
  version: string; site: { title: string; link: string; description: string; baseSiteUrl: string; baseBlogUrl: string; language: string };
  authors: { id: number; login: string; email: string; displayName: string }[]; terms: WxrTerm[]; items: WxrItem[]; warnings: string[];
};
const gmt = (s: string): string | null => (!s || s.startsWith('0000-00-00') ? null : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? `${s.replace(' ', 'T')}Z` : null);
const local = (s: string): string | null => (!s || s.startsWith('0000-00-00') ? null : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? s : null);
const num = (s: string) => { const n = parseInt(s, 10); return Number.isFinite(n) ? n : 0; };

export function parseWxr(xml: string): Wxr {
  const doc = parseXml(xml);
  const rss = kid(doc, 'rss'); const ch = kid(rss, 'channel');
  if (!rss || !ch) throw new RangeError('WXR ではありません（rss/channel がありません）');
  const warnings: string[] = [];
  const wxr: Wxr = {
    version: txt(ch, 'wp:wxr_version'),
    site: { title: txt(ch, 'title'), link: txt(ch, 'link'), description: txt(ch, 'description'), baseSiteUrl: txt(ch, 'wp:base_site_url'), baseBlogUrl: txt(ch, 'wp:base_blog_url'), language: txt(ch, 'language') },
    authors: kids(ch, 'wp:author').map((a) => ({ id: num(txt(a, 'wp:author_id')), login: txt(a, 'wp:author_login'), email: txt(a, 'wp:author_email'), displayName: txt(a, 'wp:author_display_name') })),
    terms: [
      ...kids(ch, 'wp:category').map((c) => ({ taxonomy: 'category', id: num(txt(c, 'wp:term_id')), slug: txt(c, 'wp:category_nicename'), name: txt(c, 'wp:cat_name'), parent: txt(c, 'wp:category_parent'), description: txt(c, 'wp:category_description') })),
      ...kids(ch, 'wp:tag').map((c) => ({ taxonomy: 'post_tag', id: num(txt(c, 'wp:term_id')), slug: txt(c, 'wp:tag_slug'), name: txt(c, 'wp:tag_name'), parent: '', description: txt(c, 'wp:tag_description') })),
      ...kids(ch, 'wp:term').map((c) => ({ taxonomy: txt(c, 'wp:term_taxonomy'), id: num(txt(c, 'wp:term_id')), slug: txt(c, 'wp:term_slug'), name: txt(c, 'wp:term_name'), parent: txt(c, 'wp:term_parent'), description: txt(c, 'wp:term_description') })),
    ],
    items: [], warnings,
  };
  for (const it of kids(ch, 'item')) {
    const id = num(txt(it, 'wp:post_id'));
    const metaAll: [string, unknown][] = [];
    for (const m of kids(it, 'wp:postmeta')) {
      const key = txt(m, 'wp:meta_key'); const raw = kid(m, 'wp:meta_value')?.text ?? '';
      let val: unknown = raw;
      if (isSerialized(raw)) { try { val = phpUnserialize(raw); } catch (e) { warnings.push(`投稿 ${id} のメタ ${key}: ${(e as Error).message}`); } }
      metaAll.push([key, val]);
    }
    const meta: Record<string, unknown> = Object.create(null);
    for (const [k, v] of metaAll) if (!(k in meta) && k !== '__proto__') meta[k] = v;
    wxr.items.push({
      id, type: txt(it, 'wp:post_type'), status: txt(it, 'wp:status'), title: txt(it, 'title'), link: txt(it, 'link'), guid: txt(it, 'guid'), slug: txt(it, 'wp:post_name'),
      dateGmt: gmt(txt(it, 'wp:post_date_gmt')), localDate: local(txt(it, 'wp:post_date')), content: txt(it, 'content:encoded') ? kid(it, 'content:encoded')!.text : '', excerpt: kid(it, 'excerpt:encoded')?.text ?? '',
      parentId: num(txt(it, 'wp:post_parent')), menuOrder: num(txt(it, 'wp:menu_order')), author: txt(it, 'dc:creator'), sticky: txt(it, 'wp:is_sticky') === '1', hasPassword: txt(it, 'wp:post_password') !== '', commentStatus: txt(it, 'wp:comment_status'),
      terms: kids(it, 'category').map((c) => ({ domain: c.attrs.domain ?? 'category', slug: c.attrs.nicename ?? '', name: c.text.trim() })),
      meta, metaAll, attachmentUrl: txt(it, 'wp:attachment_url') || null,
      comments: kids(it, 'wp:comment').map((c) => ({ id: num(txt(c, 'wp:comment_id')), author: txt(c, 'wp:comment_author'), email: txt(c, 'wp:comment_author_email'), url: txt(c, 'wp:comment_author_url'), dateGmt: gmt(txt(c, 'wp:comment_date_gmt')), content: kid(c, 'wp:comment_content')?.text ?? '', approved: txt(c, 'wp:comment_approved'), parentId: num(txt(c, 'wp:comment_parent')), type: txt(c, 'wp:comment_type'), userId: num(txt(c, 'wp:comment_user_id')) })),
    });
  }
  return wxr;
}

/**
 * WXR の本文（content:encoded）だけを差し替えた新しい WXR を返す。移行前処理（ショートコードの展開・内部リンクの書き換え）をかけた本文を、
 * 移行先の WXR 取り込みへそのまま渡すために使う。replacements は wp:post_id → 新しい本文。それ以外の部分（メタ・用語・日付など）は 1 文字も変えない。
 * CDATA の中の "]]>" は分割して安全に埋め込む。対象の投稿に content:encoded が無ければ何もしない。
 */
export function rewriteWxrContent(xml: string, replacements: ReadonlyMap<number, string>): { xml: string; replaced: number } {
  let replaced = 0;
  const out = xml.replace(/<item>[\s\S]*?<\/item>/g, (itemXml) => {
    const idm = /<wp:post_id>\s*(\d+)\s*<\/wp:post_id>/.exec(itemXml);
    const next = idm ? replacements.get(Number(idm[1])) : undefined;
    if (next === undefined || !/<content:encoded>[\s\S]*?<\/content:encoded>/.test(itemXml)) return itemXml;
    replaced++;
    const cdata = `<![CDATA[${next.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`;
    return itemXml.replace(/<content:encoded>[\s\S]*?<\/content:encoded>/, () => `<content:encoded>${cdata}</content:encoded>`);
  });
  return { xml: out, replaced };
}
