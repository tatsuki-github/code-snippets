import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { plan, sourceInventory, verify, type Config } from '../src/pipeline';
import { parseWxr } from '../src/lib/wxrParse';
import type { Entry } from '../src/lib/inventoryDiff';

const xml = readFileSync(join(import.meta.dirname, '../samples/site.xml'), 'utf8');
const cfg = JSON.parse(readFileSync(join(import.meta.dirname, '../samples/config.json'), 'utf8')) as Config;
const p = plan(xml, cfg);
const byId = (id: number) => p.patches.find((x) => x.wpId === id)!;

describe('監査', () => {
  it('このサイトの落とし穴を件数つきで洗い出す(ページビルダー・動的ブロック・独自タクソノミー・日本語スラッグ・非公開のメディアなど)', () => {
    const codes = p.audit.risks.map((r) => r.code);
    for (const c of ['custom_meta', 'acf', 'page_builder', 'dynamic_blocks', 'plugin_blocks', 'shortcodes_unhandled', 'custom_taxonomy', 'slug_encoded', 'slug_duplicate', 'media_private_host', 'status_downgrade', 'missed_schedule', 'zero_date', 'menus', 'comments']) expect(codes, c).toContain(c);
    expect(p.audit.risks[0]!.level).toBe('high');
    expect(p.audit.counts.post).toEqual({ publish: 3, draft: 1, private: 1, future: 1 });
    expect(p.audit.slugs.duplicates).toEqual([{ type: 'page', slug: 'about', ids: [9, 10] }]);
    expect(p.audit.shortcodes.map((s) => [s.name, s.handled])).toEqual([['caption', true], ['contact-form-7', false], ['gallery', true]]);
    expect(p.wxr.warnings).toEqual([]); // サンプルのシリアライズ値は壊れていない
  });
});

describe('スラッグとリダイレクト', () => {
  it('日本語スラッグをデコード。同名の固定ページは親のスラッグを付けて一意にする', () => {
    const m = Object.fromEntries(p.slugs.map((s) => [s.id, s.slug]));
    expect(m).toMatchObject({ 1: '桜の季節', 3: 'ジャズの夜', 9: 'about', 10: 'team-about', 11: 'work-a' });
    expect(p.slugs.find((s) => s.id === 10)!.changes).toEqual(['parent_prefix']);
  });
  it('旧 URL(日本語は %エンコードの大文字とデコード形の両方・末尾スラッシュあり/なし)から新しいパスへ。問題のない規則だけ', () => {
    const m = Object.fromEntries(p.redirects.flat.map((r) => [r.source, r.destination]));
    expect(m['/2026/04/%E6%A1%9C%E3%81%AE%E5%AD%A3%E7%AF%80/']).toBe('/posts/桜の季節');
    expect(m['/2026/04/桜の季節']).toBe('/posts/桜の季節');
    expect(m['/2026/03/hello-wordpress']).toBe('/posts/hello-wordpress');
    expect(m['/team/about/']).toBe('/team-about'); expect(m['/company/about/']).toBe('/about');
    expect(m['/2026/04/%E6%A1%9C%E3%81%AE%E5%AD%A3%E7%AF%80/sakura/']).toBe('/posts/桜の季節'); // 添付ページ → 親の記事
    expect(m['/tag/%E6%A1%9C/']).toBe('/tags/桜'); expect(Object.keys(m).some((k) => k.includes('%25'))).toBe(false); // 二重エンコードなし
    expect(m['/category/news/tech/']).toBe('/category/tech'); expect(m['/genre/jazz/']).toBe('/genres/jazz'); expect(m['/feed/']).toBe('/rss.xml');
    expect(p.redirects.issues).toEqual([]);
    expect(p.redirects.rules.every((r) => r.type === 301 && r.enabled)).toBe(true);
  });
  it('旧と新が同じ(/company/ など)・下書きは規則を作らない。?p=ID 形式は別に返す', () => {
    const src = p.redirects.flat.map((r) => r.source);
    expect(src).not.toContain('/company/'); expect(src.some((s) => s.includes('draft'))).toBe(false);
    expect(p.redirects.skipped.map((s) => s.path)).toEqual(expect.arrayContaining(['/company/', '/team/', '/portfolio/work-a/']));
    expect(p.redirects.queryRules).toEqual(expect.arrayContaining([{ query: 'p=1', path: '/', destination: '/posts/桜の季節' }, { query: 'page_id=10', path: '/', destination: '/team-about' }]));
    expect(p.redirects.queryRules.some((q) => q.query === 'p=4')).toBe(false); // 下書き
  });
});

describe('本文の前処理(整えた WXR)', () => {
  const prepared = parseWxr(p.content.xml);
  const body = (id: number) => prepared.items.find((i) => i.id === id)!.content;
  it('caption と gallery をブロックのマークアップに。フォーム(contact-form-7)は残して一覧に出す', () => {
    expect(body(2)).toContain('<!-- wp:image {"align":"center"} -->'); expect(body(2)).toContain('<figcaption class="wp-element-caption">近所の桜</figcaption>');
    expect(body(2)).toContain('<!-- wp:gallery {"ids":[20,21],"columns":2} -->'); expect(body(2)).toContain('http://mysite.local/wp-content/uploads/2026/03/concert.jpg');
    expect(body(2)).toContain('[contact-form-7 id="5" title="お問い合わせ"]');
    expect(p.content.unknownShortcodes).toEqual({ 'contact-form-7': 1 });
  });
  it('内部リンクを新しいパスへ。下書きへのリンクは解決できないものとして報告。外部サイトは触らない', () => {
    expect(body(1)).toContain('href="/posts/hello-wordpress"'); expect(body(3)).toContain('href="/posts/hello-wordpress"'); expect(body(3)).toContain('href="https://other.example.org/"');
    expect(body(1)).toContain('https://blog.example.com/?p=4'); expect(p.content.links.unresolved).toEqual(['https://blog.example.com/?p=4']);
    expect(p.content.links.changed).toBe(2); // 記事 1 → hello-wordpress、記事 3 → hello-wordpress
  });
  it('変更のない投稿・メタ・用語・日付は 1 文字も変わらない(本文を差し替えた 3 件だけ違う)', () => {
    expect(p.content.replaced).toBe(3);
    const orig = parseWxr(xml);
    const strip = (items: ReturnType<typeof parseWxr>['items']) => items.map((i) => ({ ...i, content: undefined }));
    expect(strip(prepared.items)).toEqual(strip(orig.items));
    for (const i of orig.items) if (![1, 2, 3].includes(i.id)) expect(prepared.items.find((x) => x.id === i.id)!.content).toBe(i.content);
  });
});

describe('取り込み後の補完(patches)', () => {
  it('カスタムフィールドは型に合わせて変換(カンマ入りの数値・ACF の日付・リピーター)。安全でない url は理由つきで除く', () => {
    expect(byId(1).patch.data).toEqual({ price: 1200, released: '2026-04-01T00:00:00Z' });
    expect(byId(3).patch.data).toEqual({ lineup: [{ name: '山田太郎', inst: 'ピアノ' }, { name: '鈴木花子', inst: 'ベース' }] });
    expect(byId(3).patch.skipped).toEqual([{ key: 'venue_url', reason: expect.stringContaining('url の規則') }]);
  });
  it('SEO(Yoast のテンプレート変数を解決)・公開日(UTC)・分類(日本語のタグはデコード)・byline・探すためのスラッグ(元と整形後)', () => {
    const one = byId(1);
    expect(one.patch).toMatchObject({ slug: '桜の季節', publishedAt: '2026-04-01T03:00:00Z', seo: { title: '桜の季節 - ひだまり日記', description: '桜の便りをお届けします。' }, taxonomies: { category: ['news'], tag: ['桜'] }, bylines: [{ bylineId: 'BYL_ADMIN' }] });
    expect(one.lookup).toEqual(['%e6%a1%9c%e3%81%ae%e5%ad%a3%e7%af%80', '桜の季節']);
    expect(byId(3).patch.taxonomies).toEqual({ genre: ['jazz'] });
    expect(byId(10).patch.slug).toBe('team-about'); expect(byId(10).lookup).toEqual(['about', 'team-about']);
    expect(p.patches.map((x) => x.wpId)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]); // 添付・メニュー・再利用ブロックは記事ではない
    expect(byId(4).patch.publishedAt).toBeUndefined(); // 下書き(日付なし)
  });
});

describe('移行後の突き合わせ', () => {
  const src = sourceInventory(p.wxr, cfg, new Date('2026-11-09T00:00:00Z'));
  it('移行元の一覧: ステータスは取り込みの対応表で(private・過去の future → draft)。日本語スラッグは整形後', () => {
    const m = Object.fromEntries(src.map((e) => [`${e.group}/${e.slug}`, e.status]));
    expect(m).toMatchObject({ 'posts/桜の季節': 'published', 'posts/draft-post': 'draft', 'posts/private-memo': 'draft', 'posts/missed-schedule': 'draft', 'pages/team-about': 'published' });
    expect(src).toHaveLength(11);
  });
  const imported = (over: (e: Entry) => Entry | null = (e) => e): Entry[] => src.flatMap((e) => { const r = over({ ...e }); return r ? [r] : []; });
  it('取り込み結果が移行元どおりなら ok。移行先がスラッグを %エンコードのまま持っていても同じ記事として照合', () => {
    expect(verify(p.wxr, imported(), cfg, new Date('2026-11-09T00:00:00Z')).ok).toBe(true);
    const enc = imported((e) => ({ ...e, slug: e.slug === '桜の季節' ? encodeURIComponent(e.slug).toLowerCase() : e.slug }));
    expect(verify(p.wxr, enc, cfg, new Date('2026-11-09T00:00:00Z')).ok).toBe(true);
  });
  it('足りない記事・非公開が公開になった・日付がタイムゾーンでずれた・余分な記事を検出', () => {
    const t = imported((e) => (e.slug === 'work-a' ? null : e.slug === 'private-memo' ? { ...e, status: 'published' } : e.slug === 'hello-wordpress' ? { ...e, date: '2026-03-01T12:00:00Z' } : e)).concat([{ group: 'posts', slug: 'extra', status: 'draft' }]);
    const d = verify(p.wxr, t, cfg, new Date('2026-11-09T00:00:00Z'));
    expect(d.ok).toBe(false);
    expect(d.missing.map((e) => e.slug)).toEqual(['work-a']); expect(d.extra.map((e) => e.slug)).toEqual(['extra']);
    expect(d.statusMismatch).toEqual([{ key: 'posts/private-memo', source: 'draft', target: 'published' }]);
    expect(d.dateMismatch.map((x) => [x.key, x.diffSec])).toEqual([['posts/hello-wordpress', 9 * 3600]]);
  });
});
