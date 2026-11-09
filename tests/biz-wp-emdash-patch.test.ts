import { describe, expect, it } from 'vitest';
import { buildPatch, coerceValue, isSafeUrl, resolveSeoTemplate } from '../scripts/catalog/biz-library/wpEmdashPatch';
import type { WxrItem } from '../scripts/catalog/biz-library/wxrParse';

const item = (o: Partial<WxrItem> = {}): WxrItem => ({ id: 1, type: 'post', status: 'publish', title: '桜の季節', link: '', guid: '', slug: 'sakura', dateGmt: '2026-04-01T03:00:00Z', localDate: '2026-04-01 12:00:00', content: '', excerpt: '', parentId: 0, menuOrder: 0, author: 'admin', sticky: false, hasPassword: false, commentStatus: 'open', terms: [], meta: {}, metaAll: [], attachmentUrl: null, comments: [], ...o });

describe('isSafeUrl / coerceValue', () => {
  it('url の規則: 絶対の http(s)・mailto・tel・サイト内のパス・フラグメントだけ', () => {
    for (const ok of ['https://example.com/a?b=1', 'http://a.example', 'mailto:a@b.c', 'tel:0312345678', '/about', '#top']) expect(isSafeUrl(ok), ok).toBe(true);
    for (const ng of ['//evil.com', '/\\evil.com', 'javascript:alert(1)', 'data:text/html,x', 'www.example.com', '', 'https://', 'ftp://x', '/a\nb']) expect(isSafeUrl(ng), ng).toBe(false);
  });
  it('数値(カンマ・空白を除く)・整数・真偽値・ACF の日付 Ymd・WordPress の日時・文字列', () => {
    expect(coerceValue('1,200', 'number')).toEqual({ ok: true, value: 1200 });
    expect(coerceValue('1.5', 'integer')).toMatchObject({ ok: false }); expect(coerceValue('', 'number')).toMatchObject({ ok: false }); expect(coerceValue('abc', 'number')).toMatchObject({ ok: false });
    expect(coerceValue('1', 'boolean')).toEqual({ ok: true, value: true }); expect(coerceValue('', 'boolean')).toEqual({ ok: true, value: false }); expect(coerceValue('maybe', 'boolean')).toMatchObject({ ok: false });
    expect(coerceValue('20260501', 'datetime')).toEqual({ ok: true, value: '2026-05-01T00:00:00Z' });
    expect(coerceValue('2026-05-01 09:00:00', 'datetime')).toEqual({ ok: true, value: '2026-05-01T09:00:00.000Z' });
    expect(coerceValue('20261345', 'datetime')).toMatchObject({ ok: false }); expect(coerceValue('今日', 'datetime')).toMatchObject({ ok: false });
    expect(coerceValue(5, 'string')).toEqual({ ok: true, value: '5' }); expect(coerceValue(['a'], 'string')).toMatchObject({ ok: false });
    expect(coerceValue('javascript:x', 'url')).toMatchObject({ ok: false });
  });
  it('json / repeater: JSON 文字列は解析、展開済みの値はそのまま。image / file は添付 ID が移行先のメディアに解決できるときだけ。リッチテキストは対象外', () => {
    expect(coerceValue('[{"a":1}]', 'json')).toEqual({ ok: true, value: [{ a: 1 }] }); expect(coerceValue('{bad', 'json')).toMatchObject({ ok: false });
    expect(coerceValue('a:1:{i:0;s:1:"a";}', 'repeater')).toMatchObject({ ok: false, reason: expect.stringContaining('展開されていない' ) }); // 壊れたシリアライズ値は書かない
    expect(coerceValue('N;', 'json')).toMatchObject({ ok: false }); expect(coerceValue('text', 'repeater')).toMatchObject({ ok: false, reason: expect.stringContaining('配列') });
    expect(coerceValue('plain text', 'json')).toEqual({ ok: true, value: 'plain text' });
    expect(coerceValue([{ label: 'x' }], 'repeater')).toEqual({ ok: true, value: [{ label: 'x' }] });
    const mediaMap = (id: number) => (id === 9 ? { id: 'M9', src: '/m/9' } : null);
    expect(coerceValue('9', 'image', { mediaMap })).toEqual({ ok: true, value: { id: 'M9', src: '/m/9' } });
    expect(coerceValue('10', 'image', { mediaMap })).toMatchObject({ ok: false, reason: expect.stringContaining('メディア') });
    expect(coerceValue('x', 'file', { mediaMap })).toMatchObject({ ok: false }); expect(coerceValue('9', 'image')).toMatchObject({ ok: false });
    expect(coerceValue('x', 'portableText')).toMatchObject({ ok: false });
  });
});

describe('resolveSeoTemplate', () => {
  it('%%title%% %%sep%% %%sitename%% を解決。解決できない変数(%%primary_category%% など)が残るなら null', () => {
    expect(resolveSeoTemplate('%%title%% %%sep%% %%sitename%%', { title: '桜', sitename: '日記', sep: '|' })).toBe('桜 | 日記');
    expect(resolveSeoTemplate('%%title%% %%page%%', { title: '桜', sitename: '', sep: '-' })).toBe('桜');
    expect(resolveSeoTemplate('%%title%% %%primary_category%%', { title: '桜', sitename: '', sep: '-' })).toBeNull();
    expect(resolveSeoTemplate('%title% | %sitename%', { title: 'x', sitename: 'y', sep: '-' })).toBeNull(); // Rank Math 形式の変数は未対応
    expect(resolveSeoTemplate('ただの文字列', { title: '', sitename: '', sep: '-' })).toBe('ただの文字列');
  });
});

describe('buildPatch', () => {
  const fieldTypes = { price: 'number', cta_url: 'url', released: 'datetime', hero: 'image', featured: 'boolean' } as const;
  it('スラッグ・公開日(UTC)・カスタムフィールド(型に合わせて変換)。変換できないものは理由つきで skipped', () => {
    const p = buildPatch(item({ meta: { price: '1,200', cta_url: 'javascript:x', released: '20260501', hero: '9', featured: '1', unmapped: 'x' } }), {
      slug: 'sakura-2026', fieldTypes, mediaMap: (id) => (id === 9 ? { id: 'M9' } : null),
      fieldMap: { price: { field: 'price' }, cta_url: { field: 'cta_url' }, released: { field: 'released' }, hero: { field: 'hero' }, featured: { field: 'featured' }, missing_in_item: { field: 'x' } },
    });
    expect(p.slug).toBe('sakura-2026'); expect(p.publishedAt).toBe('2026-04-01T03:00:00Z');
    expect(p.data).toEqual({ price: 1200, released: '2026-05-01T00:00:00Z', hero: { id: 'M9' }, featured: true });
    expect(p.skipped).toEqual([{ key: 'cta_url', reason: expect.stringContaining('url の規則') }]);
  });
  it('型が分からないフィールドは skipped。convert で差し替え。convert の例外も skipped', () => {
    const p = buildPatch(item({ meta: { a: '1', b: '2', c: '3' } }), { fieldMap: { a: { field: 'unknown_field' }, b: { field: 'b', convert: (v) => Number(v) * 2 }, c: { field: 'c', convert: () => { throw new Error('boom'); } } } });
    expect(p.data).toEqual({ b: 4 }); expect(p.skipped.map((s) => s.key)).toEqual(['a', 'c']);
  });
  it('SEO: Yoast のテンプレート変数を解決、長さの上限、canonical の旧サイト → 新サイト、noindex。Rank Math の robots 配列', () => {
    const y = buildPatch(item({ meta: { _yoast_wpseo_title: '%%title%% %%sep%% %%sitename%%', _yoast_wpseo_metadesc: 'あ'.repeat(600), _yoast_wpseo_canonical: 'https://old.example.com/sakura/', '_yoast_wpseo_meta-robots-noindex': '1' } }), { seo: true, siteName: '日記', origins: { old: 'https://old.example.com', next: 'https://new.example.com' } });
    expect(y.seo).toMatchObject({ title: '桜の季節 - 日記', canonical: 'https://new.example.com/sakura/', noIndex: true });
    expect(Array.from(y.seo!.description!)).toHaveLength(500); expect(y.seo!.description!.endsWith('…')).toBe(true);
    const r = buildPatch(item({ meta: { rank_math_title: '%%title%% %%primary_category%%', rank_math_description: '説明', rank_math_robots: ['noindex', 'nofollow'], rank_math_canonical_url: 'not a url' } }), { seo: true });
    expect(r.seo).toEqual({ description: '説明', noIndex: true }); expect(r.skipped.map((s) => s.key)).toEqual(['seo.title', 'seo.canonical']);
    expect(buildPatch(item({ meta: { _yoast_wpseo_title: 'x' } })).seo).toBeUndefined(); // seo: true のときだけ
  });
  it('タクソノミー: category → category、post_tag → tag、独自はそのまま。日本語のスラッグはデコード。重複は 1 つ。post_format は対象外。bylines', () => {
    const p = buildPatch(item({ terms: [{ domain: 'category', slug: 'news', name: 'お知らせ' }, { domain: 'post_tag', slug: '%e6%a1%9c', name: '桜' }, { domain: 'post_tag', slug: '桜', name: '桜' }, { domain: 'genre', slug: 'jazz', name: 'ジャズ' }, { domain: 'post_format', slug: 'post-format-aside', name: 'aside' }] }), { bylineOf: (l) => (l === 'admin' ? 'BYL1' : null) });
    expect(p.taxonomies).toEqual({ category: ['news'], tag: ['桜'], genre: ['jazz'] });
    expect(p.bylines).toEqual([{ bylineId: 'BYL1' }]);
    expect(buildPatch(item({ author: 'ghost' }), { bylineOf: () => null }).skipped).toEqual([{ key: 'bylines', reason: expect.stringContaining('ghost') }]);
    expect(buildPatch(item(), { taxonomyNames: { post_tag: 'keyword' } }).taxonomies).toBeUndefined();
  });
  it('公開日が無い公開記事は理由つき。下書きは理由なし', () => {
    expect(buildPatch(item({ dateGmt: null })).skipped).toEqual([{ key: 'publishedAt', reason: expect.any(String) }]);
    expect(buildPatch(item({ dateGmt: null, status: 'draft' })).skipped).toEqual([]);
  });
});
