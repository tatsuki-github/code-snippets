/**
 * WordPress の本文の移行前処理。移行先の取り込み機能（Gutenberg / クラシック HTML → Portable Text の変換）が扱えない部分を補う。
 * - findShortcodes / expandShortcodes: [name attr="v"]本文[/name] の検出と展開。[[name]] はエスケープ（[name] の文字として残す）、<pre>・<code> の中は触らない。
 *   既定の展開（defaultHandlers）は caption・gallery・embed・audio・video を Gutenberg のブロックのマークアップにして、後段の変換器がそれぞれ画像・ギャラリー・埋め込みにできるようにする。
 *   未登録のショートコードはそのまま残し、名前と件数を unknown に返す（プラグイン由来のものは意味がわからないので勝手に消さない）
 * - buildLinkMap / rewriteInternalLinks / rewritePortableTextLinks: 本文中の旧サイト内の投稿へのリンク（パーマリンク・?p=123・?page_id=123）を新しいパスへ。
 *   メディア（/wp-content/uploads/）は移行先のメディア取り込みの書き換えが担当するので、ここでは media として数えるだけ。解決できなかった内部リンクは unresolved に返す
 * 変換は文字列・素のデータのみで、HTML の厳密な解析はしない（属性の href="..." と <pre>・<code> の区切りだけを扱う）。
 */
import { normalizeForCompare, safeDecode, splitUrl } from './wpRedirects';

// ---------------- ショートコード ----------------
export type Shortcode = { name: string; attrs: Record<string, string>; positional: string[]; content: string | null; raw: string; index: number };
const NAME = '[A-Za-z_][A-Za-z0-9_-]*';
// WordPress の get_shortcode_regex と同じ構造（名前は任意。JavaScript に所有量指定子は無いので、各繰り返しが必ず '[' を消費する形にして戻りを抑える）
const SC_RE = new RegExp(`\\[(\\[?)(${NAME})(?![\\w-])([^\\]\\/]*(?:\\/(?!\\])[^\\]\\/]*)*?)(?:(\\/)\\]|\\](?:([^\\[]*(?:\\[(?!\\/\\2\\])[^\\[]*)*)\\[\\/\\2\\])?)(\\]?)`, 'g');

export function parseAttrs(s: string): { attrs: Record<string, string>; positional: string[] } {
  const attrs: Record<string, string> = Object.create(null); const positional: string[] = [];
  const re = /([A-Za-z_][\w-]*)\s*=\s*"([^"]*)"|([A-Za-z_][\w-]*)\s*=\s*'([^']*)'|([A-Za-z_][\w-]*)\s*=\s*([^\s"'\]]+)|"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const m of s.replace(/[ ​]/g, ' ').matchAll(re)) {
    const k = m[1] ?? m[3] ?? m[5];
    if (k !== undefined) { if (k !== '__proto__') attrs[k.toLowerCase()] = m[2] ?? m[4] ?? m[6] ?? ''; }
    else positional.push(m[7] ?? m[8] ?? m[9] ?? '');
  }
  return { attrs, positional };
}
/** <pre>・<code>・HTML コメントを保護領域として切り分ける。 */
function segments(text: string): { text: string; protect: boolean }[] {
  const out: { text: string; protect: boolean }[] = []; let last = 0;
  for (const m of text.matchAll(/<(pre|code)\b[\s\S]*?<\/\1>|<!--(?!\s*\/?wp:)[\s\S]*?-->/gi)) { if (m.index! > last) out.push({ text: text.slice(last, m.index), protect: false }); out.push({ text: m[0], protect: true }); last = m.index! + m[0].length; }
  if (last < text.length) out.push({ text: text.slice(last), protect: false });
  return out;
}
export function findShortcodes(text: string): Shortcode[] {
  const found: Shortcode[] = []; let base = 0;
  for (const seg of segments(text)) {
    if (!seg.protect) for (const m of seg.text.matchAll(SC_RE)) {
      if (m[1] === '[' && m[6] === ']') continue; // [[name]] はエスケープ
      const { attrs, positional } = parseAttrs(m[3] ?? '');
      found.push({ name: m[2]!.toLowerCase(), attrs, positional, content: m[4] ? null : m[5] ?? null, raw: m[0], index: base + m.index! });
    }
    base += seg.text.length;
  }
  return found;
}

export type ShortcodeHandler = (sc: Shortcode, ctx: ShortcodeContext) => string | null;
export type ShortcodeContext = { /** WordPress の添付 ID から新しい（または旧の）画像 URL。 */ mediaUrl?: (id: number) => string | null };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const block = (name: string, attrs: Record<string, unknown> | null, html: string) => `<!-- wp:${name}${attrs ? ` ${JSON.stringify(attrs)}` : ''} -->${html}<!-- /wp:${name} -->`;
const isHttp = (u: string) => /^https?:\/\//i.test(u);

export const defaultHandlers: Record<string, ShortcodeHandler> = {
  caption(sc) {
    const m = /^\s*(<a\b[^>]*>\s*<img\b[^>]*>\s*<\/a>|<img\b[^>]*>)\s*([\s\S]*)$/i.exec(sc.content ?? '');
    if (!m) return null;
    const align = (sc.attrs.align ?? '').replace(/^align/, '');
    const cap = m[2]!.trim();
    return block('image', align ? { align } : null, `<figure class="wp-block-image${align ? ` align${align}` : ''}">${m[1]}${cap ? `<figcaption class="wp-element-caption">${cap}</figcaption>` : ''}</figure>`);
  },
  gallery(sc, ctx) {
    const ids = (sc.attrs.ids ?? '').split(',').map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length || !ctx.mediaUrl) return null;
    const urls = ids.map((id) => [id, ctx.mediaUrl!(id)] as const);
    if (urls.some(([, u]) => !u)) return null; // 1 枚でも解決できなければ展開しない（欠けたギャラリーを黙って作らない）
    const columns = Number(sc.attrs.columns) || 3;
    return block('gallery', { ids, columns }, `<figure class="wp-block-gallery has-nested-images columns-${columns}">${urls.map(([id, u]) => `<!-- wp:image {"id":${id}} --><figure class="wp-block-image"><img src="${esc(u!)}" alt="" class="wp-image-${id}"/></figure><!-- /wp:image -->`).join('')}</figure>`);
  },
  embed(sc) {
    const url = (sc.content ?? '').trim();
    return isHttp(url) ? block('embed', { url }, `<figure class="wp-block-embed"><div class="wp-block-embed__wrapper">\n${esc(url)}\n</div></figure>`) : null;
  },
  audio(sc) { const src = sc.attrs.src ?? sc.attrs.mp3 ?? ''; return isHttp(src) ? block('audio', null, `<figure class="wp-block-audio"><audio controls src="${esc(src)}"></audio></figure>`) : null; },
  video(sc) { const src = sc.attrs.src ?? sc.attrs.mp4 ?? ''; return isHttp(src) ? block('video', null, `<figure class="wp-block-video"><video controls src="${esc(src)}"></video></figure>`) : null; },
};

export function expandShortcodes(text: string, o: { handlers?: Record<string, ShortcodeHandler>; context?: ShortcodeContext } = {}): { text: string; replaced: Record<string, number>; unknown: Record<string, number>; left: Record<string, number> } {
  const handlers = o.handlers ?? defaultHandlers; const ctx = o.context ?? {};
  const replaced: Record<string, number> = Object.create(null); const unknown: Record<string, number> = Object.create(null); const left: Record<string, number> = Object.create(null); // constructor などの名前でも壊れないよう、プロトタイプなし
  const bump = (m: Record<string, number>, k: string) => { m[k] = (m[k] ?? 0) + 1; };
  const out = segments(text).map((seg) => seg.protect ? seg.text : seg.text.replace(SC_RE, (raw, esc1: string, name: string, attrStr: string, selfClose: string, content: string | undefined, esc2: string) => {
    if (esc1 === '[' && esc2 === ']') return raw.slice(1, -1); // [[name]] → [name]
    const key = name.toLowerCase(); const h = Object.prototype.hasOwnProperty.call(handlers, key) ? handlers[key] : undefined;
    if (!h) { bump(unknown, key); return raw; }
    const { attrs, positional } = parseAttrs(attrStr ?? '');
    const r = h({ name: key, attrs, positional, content: selfClose ? null : content ?? null, raw, index: 0 }, ctx);
    if (r === null) { bump(left, key); return raw; }
    bump(replaced, key); return r;
  })).join('');
  return { text: out, replaced, unknown, left };
}

// ---------------- 内部リンク ----------------
export type LinkMap = { byPath: Map<string, string>; byId: Map<number, string>; origins: string[] };
/** 旧サイトの投稿の link / ID から、新しいパスの表を作る。target が null を返す投稿は含めない。 */
export function buildLinkMap(items: readonly { id: number; type: string; status: string; link: string }[], target: (item: { id: number; type: string }) => string | null, origins: readonly string[], statuses: readonly string[] = ['publish']): LinkMap {
  const byPath = new Map<string, string>(); const byId = new Map<number, string>();
  for (const it of items) {
    if (!statuses.includes(it.status) || it.type === 'attachment') continue;
    const dest = target(it); if (!dest) continue;
    byId.set(it.id, dest);
    const u = splitUrl(it.link, origins);
    if (u && !u.query) byPath.set(normalizeForCompare(u.path), dest);
  }
  return { byPath, byId, origins: [...origins] };
}
export type LinkResult = { to: string | null; kind: 'external' | 'media' | 'internal' | 'unresolved' };
export function resolveLink(href: string, map: LinkMap): LinkResult {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || /^(mailto:|tel:|javascript:|data:)/i.test(trimmed)) return { to: null, kind: 'external' };
  const u = splitUrl(trimmed, map.origins); // 別のオリジンの絶対 URL は null
  if (!u) return { to: null, kind: 'external' };
  const hash = trimmed.includes('#') ? trimmed.slice(trimmed.indexOf('#')) : '';
  if (/^\/wp-content\/uploads\//i.test(safeDecode(u.path))) return { to: null, kind: 'media' };
  const q = new URLSearchParams(u.query);
  const id = Number(q.get('p') ?? q.get('page_id') ?? '');
  if (Number.isInteger(id) && id > 0) { const d = map.byId.get(id); return d ? { to: d + hash, kind: 'internal' } : { to: null, kind: 'unresolved' }; }
  const d = map.byPath.get(normalizeForCompare(u.path));
  return d ? { to: d + hash, kind: 'internal' } : { to: null, kind: 'unresolved' };
}
export type RewriteReport = { changed: number; media: number; unresolved: string[] };
export function rewriteInternalLinks(html: string, map: LinkMap): { html: string; report: RewriteReport } {
  const report: RewriteReport = { changed: 0, media: 0, unresolved: [] };
  const out = segments(html).map((seg) => seg.protect ? seg.text : seg.text.replace(/(<a\b[^>]*?\shref\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (m, pre: string, d: string | undefined, s: string | undefined) => {
    const href = d ?? s ?? ''; const r = resolveLink(href.replace(/&amp;/g, '&'), map);
    if (r.kind === 'internal') { report.changed++; return `${pre}"${r.to!.replace(/"/g, '&quot;')}"`; }
    if (r.kind === 'media') report.media++;
    if (r.kind === 'unresolved') report.unresolved.push(href);
    return m;
  })).join('');
  return { html: out, report };
}
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
/** Portable Text（配列）の中の link の mark 定義（_type: 'link'）と画像の link を書き換える。元のデータは変更しない。 */
export function rewritePortableTextLinks<T extends Json>(blocks: T, map: LinkMap): { blocks: T; report: RewriteReport } {
  const report: RewriteReport = { changed: 0, media: 0, unresolved: [] };
  const fix = (href: string): string => { const r = resolveLink(href, map); if (r.kind === 'internal') { report.changed++; return r.to!; } if (r.kind === 'media') report.media++; if (r.kind === 'unresolved') report.unresolved.push(href); return href; };
  const walk = (v: Json, depth: number): Json => {
    if (depth > 64) throw new RangeError('Portable Text が深すぎます');
    if (Array.isArray(v)) return v.map((x) => walk(x, depth + 1));
    if (v && typeof v === 'object') {
      const o: { [k: string]: Json } = {};
      for (const [k, x] of Object.entries(v)) if (k !== '__proto__') o[k] = walk(x, depth + 1);
      if (o._type === 'link' && typeof o.href === 'string') o.href = fix(o.href);
      if (o._type === 'image') { if (typeof o.link === 'string') o.link = fix(o.link); else if (o.link && typeof o.link === 'object' && !Array.isArray(o.link) && typeof (o.link as { href?: Json }).href === 'string') o.link = { ...(o.link as object), href: fix((o.link as { href: string }).href) } as Json; }
      return o;
    }
    return v;
  };
  return { blocks: walk(blocks, 0) as T, report };
}
