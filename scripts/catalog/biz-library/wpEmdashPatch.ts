/**
 * WordPress の投稿から、取り込み後の EmDash の記事へ補う更新内容（content_update / REST の PUT の本文）を組み立てる。
 * 公式の WXR 取り込みは任意のカスタムフィールド・SEO・分類の割り当て（独自タクソノミー）などを写さないため、取り込み後に差分を当てる。
 * - buildPatch: 1 件分の { slug, data, seo, publishedAt, taxonomies, bylines } と、写せなかった項目の理由（skipped）
 *     data: fieldMap で選んだメタを、移行先のフィールドの型（fieldTypes）に合わせて変換（数値・真偽値・日付 YYYYMMDD・url の安全性・JSON）。image / file は mediaMap で解決できたものだけ
 *     seo: Yoast / Rank Math / All in One SEO の title・description・canonical・noindex。%%title%% などのテンプレート変数は解決し、解決できないタイトルは捨てる。長さの上限に合わせて切る
 *     publishedAt: wp:post_date_gmt（UTC）。無ければ入れない
 *     taxonomies: { taxonomy: [term slug] }。カテゴリ → category、タグ → tag（変更可）。日本語のスラッグはデコードして整える
 * - coerceValue: 値を移行先のフィールドの型に変換できるか（できなければ理由つきで null）
 * 取り込み先の更新 API は _rev（読み取り時の版）が必要なので、_rev の取得と実際の呼び出しは呼び出し側で行う。
 */
import type { WxrItem } from './wxrParse';
import { cleanSlug } from './wpSlugs';

export type FieldType = 'string' | 'text' | 'number' | 'integer' | 'boolean' | 'datetime' | 'url' | 'select' | 'json' | 'repeater' | 'image' | 'file' | 'slug' | 'multiSelect' | 'portableText';
export type FieldMapEntry = { field: string; /** 値の変換を差し替える（省略は型に合わせた既定の変換）。 */ convert?: (value: unknown, item: WxrItem) => unknown };
export type PatchOptions = {
  fieldMap?: Record<string, FieldMapEntry>; fieldTypes?: Record<string, FieldType>;
  /** WordPress の添付 ID → 移行先のメディアの値（{ id, src, alt, ... }）。 */ mediaMap?: (wpId: number) => unknown | null;
  /** 計画済みのスラッグ（wpSlugs.planSlugs の結果）。 */ slug?: string;
  taxonomyNames?: Record<string, string>; termSlug?: (slug: string) => string; skipTaxonomies?: readonly string[];
  bylineOf?: (login: string) => string | null;
  seo?: boolean; siteName?: string; separator?: string; /** 旧サイトのオリジンと新サイトのオリジン。canonical が旧サイトを指していたら新サイトへ。 */ origins?: { old: string; next: string };
};
export type Patch = {
  slug?: string; data: Record<string, unknown>; seo?: { title?: string | null; description?: string | null; canonical?: string | null; noIndex?: boolean };
  publishedAt?: string; taxonomies?: Record<string, string[]>; bylines?: { bylineId: string }[]; skipped: { key: string; reason: string }[];
};
export const SEO_TITLE_MAX = 200; export const SEO_DESCRIPTION_MAX = 500;

/** 移行先の url フィールドの規則: 絶対の http(s)・mailto・tel・サイト内のパス・フラグメント。// ・バックスラッシュ・制御文字・script を実行できるスキームは不可。 */
export function isSafeUrl(u: string): boolean {
  if (!u || /[\u0000-\u001f\u007f\\]/.test(u) || u.startsWith('//')) return false;
  if (/^(https?:\/\/|mailto:|tel:)/i.test(u)) { try { if (/^https?:/i.test(u)) new URL(u); return true; } catch { return false; } }
  return u.startsWith('/') || u.startsWith('#');
}
const TRUE = new Set(['1', 'true', 'on', 'yes', 'y']); const FALSE = new Set(['0', 'false', 'off', 'no', 'n', '']);
export function coerceValue(value: unknown, type: FieldType, o: { mediaMap?: PatchOptions['mediaMap'] } = {}): { ok: true; value: unknown } | { ok: false; reason: string } {
  const bad = (reason: string) => ({ ok: false as const, reason });
  const s = typeof value === 'string' ? value : value === null || value === undefined ? '' : typeof value === 'object' ? '' : String(value);
  switch (type) {
    case 'string': case 'text': case 'slug': case 'select':
      return typeof value === 'object' && value !== null ? bad('配列・オブジェクトは文字列にできない') : { ok: true, value: s };
    case 'number': case 'integer': {
      const n = Number(s.replace(/[,\s]/g, '')); if (s.trim() === '' || !Number.isFinite(n)) return bad(`数値にできない: ${s.slice(0, 30)}`);
      return type === 'integer' && !Number.isInteger(n) ? bad(`整数ではない: ${s}`) : { ok: true, value: n };
    }
    case 'boolean': { const k = s.trim().toLowerCase(); return TRUE.has(k) ? { ok: true, value: true } : FALSE.has(k) ? { ok: true, value: false } : bad(`真偽値にできない: ${s.slice(0, 20)}`); }
    case 'datetime': {
      const ymd = /^(\d{4})(\d{2})(\d{2})$/.exec(s.trim()); // ACF の日付は Ymd
      if (ymd) { const d = `${ymd[1]}-${ymd[2]}-${ymd[3]}T00:00:00Z`; return Number.isNaN(Date.parse(d)) ? bad(`日付にできない: ${s}`) : { ok: true, value: d }; }
      const t = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s) ? `${s.replace(' ', 'T')}Z` : s);
      return Number.isNaN(t) ? bad(`日時にできない: ${s.slice(0, 30)}`) : { ok: true, value: new Date(t).toISOString() };
    }
    case 'url': return isSafeUrl(s.trim()) ? { ok: true, value: s.trim() } : bad(`url の規則に合わない: ${s.slice(0, 40)}`);
    case 'json': case 'repeater': case 'multiSelect': {
      let v = value;
      if (typeof v === 'string' && /^\s*[[{]/.test(v)) { try { v = JSON.parse(v); } catch { return bad('JSON として読めない'); } }
      // PHP のシリアライズ値が展開されずに文字列のまま残っている（wxrParse の警告になった値）。そのまま書くと壊れたデータになる
      if (typeof v === 'string' && /^(?:N;|[abidsO]:\d*)/.test(v.trim())) return bad('PHP のシリアライズ値が展開されていない（元データの壊れ）');
      if ((type === 'repeater' || type === 'multiSelect') && !Array.isArray(v)) return bad(`${type} は配列が必要です`);
      return { ok: true, value: v };
    }
    case 'image': case 'file': {
      const id = Number(s); if (!Number.isInteger(id) || id <= 0) return bad('添付 ID ではない');
      const m = o.mediaMap?.(id); return m ? { ok: true, value: m } : bad(`添付 ${id} が移行先のメディアに無い（先にメディアを取り込む）`);
    }
    case 'portableText': return bad('リッチテキストは本文の変換で扱う（メタからは写さない）');
    default: return bad(`未対応の型: ${String(type)}`);
  }
}

const first = (it: WxrItem, ...keys: string[]): unknown => { for (const k of keys) if (k in it.meta && it.meta[k] !== '' && it.meta[k] !== null) return it.meta[k]; return undefined; };
/** %%title%% などのテンプレート変数を解決する。解決できない変数が残ったら null。 */
export function resolveSeoTemplate(t: string, ctx: { title: string; sitename: string; sep: string }): string | null {
  const out = t.replace(/%%(title|sitename|sitedesc|sep|page)%%/g, (_, k: string) => ({ title: ctx.title, sitename: ctx.sitename, sitedesc: '', sep: ctx.sep, page: '' }[k] ?? ''));
  return /%%[a-z_]+%%/i.test(out) || /%[a-z_]+%/i.test(out) ? null : out.replace(/\s{2,}/g, ' ').trim();
}
const cut = (s: string, max: number) => { const a = Array.from(s); return a.length > max ? a.slice(0, max - 1).join('') + '…' : s; };

export function buildPatch(item: WxrItem, o: PatchOptions = {}): Patch {
  const patch: Patch = { data: {}, skipped: [] }; const skip = (key: string, reason: string) => patch.skipped.push({ key, reason });
  if (o.slug) patch.slug = o.slug;
  if (item.dateGmt) patch.publishedAt = item.dateGmt; else if (item.status === 'publish') skip('publishedAt', '公開日（GMT）が無い');
  for (const [key, entry] of Object.entries(o.fieldMap ?? {})) {
    if (!(key in item.meta)) continue;
    const raw = item.meta[key]; const type = o.fieldTypes?.[entry.field];
    if (entry.convert) { try { patch.data[entry.field] = entry.convert(raw, item); } catch (e) { skip(key, `変換に失敗: ${(e as Error).message}`); } continue; }
    if (!type) { skip(key, `移行先のフィールド ${entry.field} の型が分からない（fieldTypes に追加）`); continue; }
    const r = coerceValue(raw, type, { mediaMap: o.mediaMap });
    if (r.ok) patch.data[entry.field] = r.value; else skip(key, `${entry.field}: ${r.reason}`);
  }
  if (o.seo) {
    const ctx = { title: item.title, sitename: o.siteName ?? '', sep: o.separator ?? '-' };
    const seo: NonNullable<Patch['seo']> = {};
    const t = first(item, '_yoast_wpseo_title', 'rank_math_title', '_aioseo_title');
    if (typeof t === 'string') { const r = resolveSeoTemplate(t, ctx); if (r) seo.title = cut(r, SEO_TITLE_MAX); else skip('seo.title', `解決できないテンプレート変数: ${t.slice(0, 40)}`); }
    const d = first(item, '_yoast_wpseo_metadesc', 'rank_math_description', '_aioseo_description');
    if (typeof d === 'string') { const r = resolveSeoTemplate(d, ctx); if (r) seo.description = cut(r, SEO_DESCRIPTION_MAX); else skip('seo.description', `解決できないテンプレート変数: ${d.slice(0, 40)}`); }
    const c = first(item, '_yoast_wpseo_canonical', 'rank_math_canonical_url');
    if (typeof c === 'string') {
      let url = c.trim();
      if (o.origins && url.startsWith(o.origins.old)) url = o.origins.next + url.slice(o.origins.old.length);
      try { new URL(url); seo.canonical = url; } catch { skip('seo.canonical', `URL として読めない: ${c.slice(0, 40)}`); }
    }
    const robots = first(item, 'rank_math_robots');
    const noindex = item.meta['_yoast_wpseo_meta-robots-noindex'] === '1' || (Array.isArray(robots) && robots.includes('noindex')) || item.meta._aioseo_noindex === '1';
    if (noindex) seo.noIndex = true;
    if (Object.keys(seo).length) patch.seo = seo;
  }
  const names = { category: 'category', post_tag: 'tag', ...(o.taxonomyNames ?? {}) }; const tax: Record<string, string[]> = {};
  for (const t of item.terms) {
    if (o.skipTaxonomies?.includes(t.domain) || ['post_format', 'nav_menu', 'link_category'].includes(t.domain)) continue;
    const name = names[t.domain as keyof typeof names] ?? t.domain; const slug = (o.termSlug ?? ((x: string) => cleanSlug(x).slug))(t.slug);
    if (!slug) { skip(`terms.${t.domain}`, `用語のスラッグが空: ${t.name}`); continue; }
    (tax[name] ??= []).includes(slug) || tax[name]!.push(slug);
  }
  if (Object.keys(tax).length) patch.taxonomies = tax;
  if (o.bylineOf && item.author) { const b = o.bylineOf(item.author); if (b) patch.bylines = [{ bylineId: b }]; else skip('bylines', `投稿者 ${item.author} の byline が無い`); }
  return patch;
}
