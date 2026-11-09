/**
 * WordPress → 別の CMS（EmDash など）へ移す前の監査。WXR（parseWxr の結果）から「移行先の取り込みで落ちる・変わる・手作業になる」点を件数つきで洗い出す。
 * - 投稿タイプ × ステータスの件数、ショートコード（名前・件数。展開できるもの/できないもの）、ページビルダー（Elementor・Divi・WPBakery・Beaver・SiteOrigin）、
 *   ブロック（サーバー側で描画する動的ブロック・プラグインのブロック）、カスタムフィールド（ACF・SEO プラグイン・その他）、独自タクソノミー、
 *   スラッグ（%エンコード・重複・空）、日付（0000-00-00・予約の取りこぼし）、メディア（取り込めないホスト）、本文内の内部リンク、パスワード保護、メニュー・コメント
 * - risks: 移行先の取り込みの既知の挙動（公式ドキュメント・ソース）に照らした注意点を、重大度・コード・件数つきで返す。判断に使う「人が決めること」の一覧
 * - auditToMarkdown: レポートを人が読める Markdown に
 * 移行先の挙動は変わりうるので、risks の文言は「公式ドキュメントでは…」「…の可能性」の形で、実環境の確認を前提にしている。
 */
import { defaultHandlers, findShortcodes } from './wpContent';
import { splitUrl } from './wpRedirects';
import type { Wxr, WxrItem } from './wxrParse';

export type Level = 'high' | 'medium' | 'low';
export type Risk = { level: Level; code: string; message: string; count: number };
export type Audit = {
  site: { title: string; link: string; language: string };
  counts: Record<string, Record<string, number>>;
  shortcodes: { name: string; count: number; posts: number; handled: boolean }[];
  builders: Record<'elementor' | 'divi' | 'wpbakery' | 'beaver' | 'siteorigin' | 'gutenberg' | 'classic', number>;
  blocks: { dynamic: { name: string; count: number }[]; plugin: { name: string; count: number }[] };
  meta: { key: string; count: number; kind: 'acf' | 'seo' | 'thumbnail' | 'builder' | 'custom'; sample: string }[];
  taxonomies: { taxonomy: string; terms: number; custom: boolean }[];
  slugs: { encoded: number; empty: number; duplicates: { type: string; slug: string; ids: number[] }[]; tooLong: number };
  dates: { zeroGmt: number; missedSchedule: number };
  media: { attachments: number; withoutUrl: number; hosts: Record<string, number>; privateHosts: string[] };
  internalLinks: { total: number; shortForm: number; media: number };
  other: { passwordProtected: number; menuItems: number; reusableBlocks: number; comments: { total: number; approved: number; spam: number }; authors: number; stickyPosts: number };
  risks: Risk[];
};
const DYNAMIC_CORE = new Set(['latest-posts', 'latest-comments', 'archives', 'categories', 'calendar', 'tag-cloud', 'search', 'rss', 'page-list', 'navigation', 'query', 'post-template', 'loginout', 'social-links', 'site-title', 'site-logo', 'site-tagline', 'post-title', 'post-content', 'post-featured-image', 'post-excerpt', 'post-date', 'post-author', 'post-terms', 'query-pagination', 'avatar', 'comments']);
const SPECIAL_TAXONOMIES = new Set(['category', 'post_tag', 'nav_menu', 'link_category', 'post_format']);
const SEO_PREFIX = /^(_yoast_wpseo_|_aioseo_|rank_math_|_seopress_|_genesis_)/;
const INTERNAL_META = /^(_edit_lock|_edit_last|_wp_|_encloseme|_pingme|_oembed_|_menu_item_)/;
const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?)|\.(local|test|localhost|internal|lan)$/i;
const inc = (m: Record<string, number>, k: string, n = 1) => { m[k] = (m[k] ?? 0) + n; };

function sample(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v) ?? String(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
}
const isContent = (i: WxrItem) => !['attachment', 'nav_menu_item', 'revision', 'customize_changeset', 'oembed_cache', 'wp_global_styles', 'wp_navigation', 'wp_template', 'wp_template_part'].includes(i.type);

export function auditWxr(wxr: Wxr, o: { now?: Date } = {}): Audit {
  const now = o.now ?? new Date();
  const items = wxr.items; const content = items.filter(isContent);
  const counts: Audit['counts'] = Object.create(null);
  for (const i of items) { counts[i.type] ??= Object.create(null); inc(counts[i.type]!, i.status); }

  const sc = new Map<string, { count: number; posts: Set<number> }>();
  const builders: Audit['builders'] = { elementor: 0, divi: 0, wpbakery: 0, beaver: 0, siteorigin: 0, gutenberg: 0, classic: 0 };
  const dyn: Record<string, number> = Object.create(null); const plug: Record<string, number> = Object.create(null);
  let linksTotal = 0, linksShort = 0, linksMedia = 0;
  const origin = [wxr.site.link, wxr.site.baseSiteUrl, wxr.site.baseBlogUrl].filter(Boolean);
  for (const i of content) {
    const c = i.content;
    for (const s of findShortcodes(c)) { const e = sc.get(s.name) ?? { count: 0, posts: new Set<number>() }; e.count++; e.posts.add(i.id); sc.set(s.name, e); }
    const hasBlocks = /<!--\s*wp:/.test(c);
    if ('_elementor_data' in i.meta || /data-elementor-type|elementor-widget/.test(c)) builders.elementor++;
    if (/\[et_pb_/.test(c) || i.meta._et_pb_use_builder === 'on') builders.divi++;
    if (/\[vc_row/.test(c) || '_wpb_vc_js_status' in i.meta) builders.wpbakery++;
    if ('_fl_builder_data' in i.meta) builders.beaver++;
    if ('panels_data' in i.meta) builders.siteorigin++;
    if (hasBlocks) builders.gutenberg++; else if (c.trim()) builders.classic++;
    for (const m of c.matchAll(/<!--\s*wp:([a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)?)(\s+\{[\s\S]*?\})?\s*(\/)?-->/g)) {
      const name = m[1]!; const bare = name.replace(/^core\//, ''); const selfClosing = m[3] === '/';
      if (name.includes('/') && !name.startsWith('core/')) inc(plug, name);
      else if ((selfClosing && !['more', 'nextpage'].includes(bare)) || DYNAMIC_CORE.has(bare)) inc(dyn, `core/${bare}`); // 保存済みのマークアップが無い（サーバー側で描画する）ブロック
    }
    for (const m of c.matchAll(/<a\b[^>]*?\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      const u = splitUrl((m[1] ?? m[2] ?? '').replace(/&amp;/g, '&'), origin); if (!u) continue;
      linksTotal++; if (/(^|&)(p|page_id|attachment_id)=\d+/.test(u.query)) linksShort++; if (/\/wp-content\/uploads\//i.test(u.path)) linksMedia++;
    }
  }

  const metaMap = new Map<string, { count: number; sample: unknown }>();
  for (const i of content) for (const [k, v] of Object.entries(i.meta)) if (!INTERNAL_META.test(k)) { const e = metaMap.get(k) ?? { count: 0, sample: v }; e.count++; metaMap.set(k, e); }
  // ACF は値の本体（name）と、フィールド定義への参照（_name = field_xxxx）を対で保存する。参照のキーは一覧から除き、本体を acf として示す
  const acfRef = new Set<string>(); const acfFields = new Set<string>();
  for (const [k, e] of metaMap) if (k.startsWith('_') && typeof e.sample === 'string' && /^field_[0-9a-f]+$/i.test(e.sample)) { acfRef.add(k); acfFields.add(k.slice(1)); }
  const meta: Audit['meta'] = [...metaMap].filter(([k]) => !acfRef.has(k)).map(([key, e]) => ({
    key, count: e.count, sample: sample(e.sample),
    kind: acfFields.has(key) ? 'acf' as const : SEO_PREFIX.test(key) ? 'seo' as const : key === '_thumbnail_id' ? 'thumbnail' as const : /^_?(elementor|et_pb|wpb|fl_builder|panels)/.test(key) ? 'builder' as const : 'custom' as const,
  })).sort((a, b) => b.count - a.count || (a.key < b.key ? -1 : 1));

  const termCounts = new Map<string, number>();
  for (const t of wxr.terms) termCounts.set(t.taxonomy, (termCounts.get(t.taxonomy) ?? 0) + 1);
  for (const i of items) for (const t of i.terms) if (!termCounts.has(t.domain)) termCounts.set(t.domain, 0);
  const taxonomies = [...termCounts].map(([taxonomy, terms]) => ({ taxonomy, terms, custom: !SPECIAL_TAXONOMIES.has(taxonomy) }));

  const bySlug = new Map<string, number[]>();
  let encoded = 0, empty = 0, tooLong = 0;
  for (const i of content) {
    if (/%[0-9a-f]{2}/i.test(i.slug)) encoded++;
    if (!i.slug && i.status !== 'auto-draft') empty++;
    if (Array.from(i.slug).length > 200) tooLong++;
    if (i.slug) { const k = `${i.type}\u0000${i.slug.toLowerCase()}`; bySlug.set(k, [...(bySlug.get(k) ?? []), i.id]); }
  }
  const duplicates = [...bySlug].filter(([, ids]) => ids.length > 1).map(([k, ids]) => ({ type: k.split('\u0000')[0]!, slug: k.split('\u0000')[1]!, ids }));

  const zeroGmt = content.filter((i) => i.dateGmt === null && i.status !== 'auto-draft').length;
  const missedSchedule = content.filter((i) => i.status === 'future' && i.dateGmt !== null && Date.parse(i.dateGmt) <= now.getTime()).length;

  const atts = items.filter((i) => i.type === 'attachment'); const hosts: Record<string, number> = Object.create(null);
  for (const a of atts) { if (!a.attachmentUrl) continue; try { inc(hosts, new URL(a.attachmentUrl).host); } catch { inc(hosts, '(不正な URL)'); } }
  const privateHosts = Object.keys(hosts).filter((h) => PRIVATE_HOST.test(h.replace(/:\d+$/, '')));
  const allComments = items.flatMap((i) => i.comments);

  const audit: Audit = {
    site: { title: wxr.site.title, link: wxr.site.link, language: wxr.site.language }, counts,
    shortcodes: [...sc].map(([name, e]) => ({ name, count: e.count, posts: e.posts.size, handled: Object.prototype.hasOwnProperty.call(defaultHandlers, name) })).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)),
    builders, blocks: { dynamic: Object.entries(dyn).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count), plugin: Object.entries(plug).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count) },
    meta, taxonomies, slugs: { encoded, empty, duplicates, tooLong }, dates: { zeroGmt, missedSchedule },
    media: { attachments: atts.length, withoutUrl: atts.filter((a) => !a.attachmentUrl).length, hosts, privateHosts },
    internalLinks: { total: linksTotal, shortForm: linksShort, media: linksMedia },
    other: { passwordProtected: content.filter((i) => i.hasPassword).length, menuItems: items.filter((i) => i.type === 'nav_menu_item').length, reusableBlocks: items.filter((i) => i.type === 'wp_block').length, comments: { total: allComments.length, approved: allComments.filter((c) => c.approved === '1').length, spam: allComments.filter((c) => c.approved === 'spam').length }, authors: wxr.authors.length, stickyPosts: content.filter((i) => i.sticky).length },
    risks: [],
  };
  audit.risks = risksOf(audit, content, wxr.warnings.length);
  return audit;
}

function risksOf(a: Audit, content: WxrItem[], warnings: number): Risk[] {
  const r: Risk[] = []; const add = (level: Level, code: string, message: string, count: number) => { if (count > 0) r.push({ level, code, message, count }); };
  const customMeta = a.meta.filter((m) => m.kind === 'custom' || m.kind === 'acf');
  add('high', 'custom_meta', 'カスタムフィールド（メタ）: 公式ドキュメントでは WXR の取り込みは任意のメタキーをコピーしない。取り込み後に content_update などで補う（キー: ' + customMeta.slice(0, 5).map((m) => m.key).join('・') + (customMeta.length > 5 ? ' ほか' : '') + '）', customMeta.length);
  add('high', 'acf', 'ACF のフィールド: リピーター・関係・画像などは WordPress の ID を指すので、移行先の ID に置き換えるまで使えない', a.meta.filter((m) => m.kind === 'acf').length);
  const b = a.builders;
  add('high', 'page_builder', `ページビルダーの記事（Elementor ${b.elementor}・Divi ${b.divi}・WPBakery ${b.wpbakery}・Beaver ${b.beaver}・SiteOrigin ${b.siteorigin}）: 変換結果が崩れやすい。描画後の HTML から作り直すか手で再構成する`, b.elementor + b.divi + b.wpbakery + b.beaver + b.siteorigin);
  add('high', 'dynamic_blocks', 'サーバー側で描画する動的ブロック（' + a.blocks.dynamic.slice(0, 4).map((x) => `${x.name}×${x.count}`).join('・') + '）: 公式ドキュメントでは保存済みのマークアップが無く、HTML ブロックとして残って何も表示されない。作り直すか削除する', a.blocks.dynamic.reduce((s, x) => s + x.count, 0));
  add('medium', 'plugin_blocks', 'プラグインのブロック（' + a.blocks.plugin.slice(0, 4).map((x) => x.name).join('・') + '）: 変換結果を確認する', a.blocks.plugin.reduce((s, x) => s + x.count, 0));
  const unhandled = a.shortcodes.filter((s) => !s.handled);
  add('medium', 'shortcodes_unhandled', 'ショートコード（' + unhandled.slice(0, 5).map((s) => `[${s.name}]×${s.count}`).join('・') + '）: 変換器は意味を知らないので、置き換え先（フォーム・埋め込み・コンポーネント）を決める', unhandled.reduce((s, x) => s + x.count, 0));
  add('low', 'shortcodes_handled', '展開できるショートコード（caption・gallery・embed・audio・video）: 取り込み前に wpContent.expandShortcodes でブロックのマークアップにそろえられる', a.shortcodes.filter((s) => s.handled).reduce((s, x) => s + x.count, 0));
  add('high', 'status_downgrade', '公開以外のステータス（private・pending・trash など）は下書きとして入る。公式ドキュメントでは WordPress の公開範囲のルールは再現されない。公開前に 1 件ずつ確認する', content.filter((i) => !['publish', 'draft', 'future', 'auto-draft', 'inherit'].includes(i.status)).length);
  add('medium', 'missed_schedule', '予約投稿のまま日付が過ぎた記事（future で過去日）: 取り込みでは下書きになり、日付は元のまま', a.dates.missedSchedule);
  add('medium', 'zero_date', '公開日（GMT）が無い記事: 取り込み後に公開すると現在の日時になる', a.dates.zeroGmt);
  add('high', 'custom_taxonomy', '独自タクソノミー（' + a.taxonomies.filter((t) => t.custom).map((t) => t.taxonomy).join('・') + '）: WXR では移行先に定義が無いと割り当てがスキップされる。先に定義を作る', a.taxonomies.filter((t) => t.custom).length);
  add('high', 'slug_encoded', '日本語など %エンコードされたスラッグ: 公式の WXR パーサーは post_name をそのまま保持するため、取り込み後のスラッグが %エンコードのままになる可能性がある。実環境で確認し、wpSlugs.planSlugs で整えたスラッグに更新する', a.slugs.encoded);
  add('high', 'slug_duplicate', '同じ投稿タイプで重複するスラッグ（階層のある固定ページなど）: 移行先はコレクション・スラッグ・ロケールで既存と照合し、重複はスキップされる。planSlugs で一意にする', a.slugs.duplicates.length);
  add('medium', 'slug_empty', 'スラッグが空の記事: タイトルから自動生成される（日本語タイトルだと意図しない形になる）', a.slugs.empty);
  add('high', 'media_private_host', 'メディアが公開されていないホスト（' + a.media.privateHosts.join('・') + '）にある: 移行先のサーバーからダウンロードできない。トンネルなどで一時的に公開する', a.media.privateHosts.length);
  add('medium', 'media_missing_url', '添付ファイルの URL が無い: ダウンロードできない', a.media.withoutUrl);
  add('medium', 'internal_links', '本文内の旧サイトの投稿へのリンク（?p=123 形式 ' + a.internalLinks.shortForm + ' 件）: パーマリンクが変わるとリンク切れ。wpContent.rewriteInternalLinks で書き換え、旧 URL はリダイレクトで救う', a.internalLinks.total - a.internalLinks.media);
  add('medium', 'password', 'パスワード保護の記事: 保護の状態は移行されない。公開範囲を決めてから取り込む', a.other.passwordProtected);
  add('medium', 'menus', 'メニュー（ナビ項目）: WXR の取り込みでは移行されない（公式ドキュメントではエクスポーター 1.2.0 以降のみ）。手で作り直すか menu API で作る', a.other.menuItems);
  add('medium', 'comments', 'コメント: WXR の取り込みでは移行されない（エクスポーター 1.2.0 以降のみ）。スパム ' + a.other.comments.spam + ' 件を含む', a.other.comments.total);
  add('low', 'reusable_blocks', '再利用ブロック（wp_block）: セクションとして取り込まれる。本文からの参照（wp:block）は別途確認', a.other.reusableBlocks);
  add('low', 'parse_warnings', 'WXR の読み取りで警告があった（壊れたシリアライズ値など）', warnings);
  return r.sort((x, y) => ({ high: 0, medium: 1, low: 2 }[x.level] - { high: 0, medium: 1, low: 2 }[y.level]) || y.count - x.count);
}

export function auditToMarkdown(a: Audit): string {
  const L: string[] = [`# 移行前の監査: ${a.site.title}`, '', `- サイト: ${a.site.link}（${a.site.language || '言語不明'}）`, ''];
  L.push('## 件数（投稿タイプ × ステータス）', '', '| 投稿タイプ | ステータス |', '|---|---|');
  for (const [t, s] of Object.entries(a.counts)) L.push(`| ${t} | ${Object.entries(s).map(([k, n]) => `${k} ${n}`).join('・')} |`);
  L.push('', '## 注意点', '', '| 重大度 | コード | 内容 | 件数 |', '|---|---|---|--:|');
  for (const x of a.risks) L.push(`| ${x.level} | ${x.code} | ${x.message.replace(/\|/g, '\\|')} | ${x.count} |`);
  if (!a.risks.length) L.push('| - | - | 注意点はありません | 0 |');
  L.push('', '## カスタムフィールド', '', '| キー | 件数 | 種別 | 例 |', '|---|--:|---|---|');
  for (const m of a.meta.slice(0, 30)) L.push(`| ${m.key} | ${m.count} | ${m.kind} | ${m.sample.replace(/\|/g, '\\|').replace(/\n/g, ' ')} |`);
  L.push('', `メディア ${a.media.attachments} 件（${Object.entries(a.media.hosts).map(([h, n]) => `${h} ${n}`).join('・') || 'なし'}）`, '');
  return L.join('\n');
}
