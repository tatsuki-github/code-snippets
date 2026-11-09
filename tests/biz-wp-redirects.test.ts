import { describe, expect, it } from 'vitest';
import { buildRedirects, flattenChains, normalizeForCompare, splitUrl, suggestFrom404s, toCloudflareRedirects, toCsv, toSeedRedirects, urlFromPattern, validateRules, type Item, type RedirectRule, type Source } from '../scripts/catalog/biz-library/wpRedirects';

const O = 'https://example.com';
const it_ = (o: Partial<Item> & { id: number }): Item => ({ type: 'post', status: 'publish', slug: `p${o.id}`, link: `${O}/${o.slug ?? `p${o.id}`}/`, parentId: 0, attachmentUrl: null, ...o });
const src = (items: Item[], extra: Partial<Source> = {}): Source => ({ items, site: { link: O }, ...extra });
const targets = { post: (i: Item) => urlFromPattern('/posts/{slug}', i.slug), page: (i: Item) => urlFromPattern('/{slug}', i.slug) };
const by = (r: RedirectRule[]) => Object.fromEntries(r.map((x) => [x.source, x.destination]));

describe('splitUrl / normalizeForCompare / urlFromPattern', () => {
  it('パスとクエリを取り出す。別オリジンは null。相対パスは可', () => {
    expect(splitUrl('https://example.com/a/b/?x=1', [O])).toEqual({ path: '/a/b/', query: 'x=1' });
    expect(splitUrl('https://other.com/a/', [O])).toBeNull();
    expect(splitUrl('/a/b', [O])).toEqual({ path: '/a/b', query: '' });
    expect(splitUrl('https://example.com/%E6%97%A5/')!.path).toBe('/%E6%97%A5/');
    expect(splitUrl('http://[bad')).toBeNull();
  });
  it('比較用の正規形は %エンコードの大文字小文字・末尾スラッシュ・大文字小文字を無視', () => {
    expect(normalizeForCompare('/%E6%97%A5%E8%A8%98/')).toBe(normalizeForCompare('/%e6%97%a5%e8%a8%98'));
    expect(normalizeForCompare('/日記/')).toBe(normalizeForCompare('/%E6%97%A5%E8%A8%98'));
    expect(normalizeForCompare('/')).toBe('/'); expect(normalizeForCompare('/A/')).toBe('/a'); expect(normalizeForCompare('/%ZZ')).toBe('/%zz');
  });
  it('パターンにスラッグを入れる。パターンが不正なら例外', () => {
    expect(urlFromPattern('/posts/{slug}', 'hello')).toBe('/posts/hello');
    expect(() => urlFromPattern('posts/{slug}', 'x')).toThrow(); expect(() => urlFromPattern('/posts', 'x')).toThrow();
  });
});

describe('buildRedirects', () => {
  it('公開済みの投稿・固定ページを新しいパスへ。末尾スラッシュあり・なしの両方。下書きは対象外。?p=ID は queryRules', () => {
    const r = buildRedirects(src([it_({ id: 1, slug: 'hello', link: `${O}/2026/05/hello/` }), it_({ id: 2, type: 'page', slug: 'about', link: `${O}/company/about/` }), it_({ id: 3, status: 'draft', link: `${O}/?p=3` })]), { targets });
    expect(by(r.rules)).toEqual({ '/2026/05/hello/': '/posts/hello', '/2026/05/hello': '/posts/hello', '/company/about/': '/about', '/company/about': '/about' });
    expect(r.queryRules).toEqual([{ query: 'p=1', path: '/', destination: '/posts/hello' }, { query: 'page_id=2', path: '/', destination: '/about' }]);
  });
  it('旧 URL と新 URL が同じなら規則を作らない(自己リダイレクト防止)。移行先のない投稿タイプ・別オリジンは skipped', () => {
    const r = buildRedirects(src([it_({ id: 1, type: 'page', slug: 'about', link: `${O}/about/` }), it_({ id: 2, type: 'portfolio', slug: 'w', link: `${O}/portfolio/w/` }), it_({ id: 3, slug: 'x', link: 'https://other.com/x/' })]), { targets });
    expect(r.rules).toEqual([]);
    expect(r.skipped.map((s) => s.reason)).toEqual(expect.arrayContaining([expect.stringContaining('同じ'), expect.stringContaining('portfolio'), expect.stringContaining('オリジン')]));
  });
  it('日本語のスラッグ: 大文字の %エンコード形とデコード形の両方(既定)。encoded / decoded で絞れる', () => {
    const item = it_({ id: 1, slug: '%e6%97%a5%e8%a8%98', link: `${O}/%e6%97%a5%e8%a8%98/` });
    const t = { post: () => '/posts/日記' };
    const both = buildRedirects(src([item]), { targets: t, trailingSlashVariants: false }).rules.map((x) => x.source);
    expect(both).toEqual(['/%E6%97%A5%E8%A8%98/', '/日記/']);
    expect(buildRedirects(src([item]), { targets: t, encoding: 'encoded', trailingSlashVariants: false }).rules.map((x) => x.source)).toEqual(['/%E6%97%A5%E8%A8%98/']);
    expect(buildRedirects(src([item]), { targets: t, encoding: 'decoded', trailingSlashVariants: false }).rules.map((x) => x.source)).toEqual(['/日記/']);
  });
  it('カテゴリ・タグ・独自タクソノミー(階層は親を連ねる)・投稿者・フィード', () => {
    const terms = [{ taxonomy: 'category', id: 1, slug: 'news', parent: '' }, { taxonomy: 'category', id: 2, slug: 'tech', parent: 'news' }, { taxonomy: 'post_tag', id: 3, slug: 'wp', parent: '' }, { taxonomy: 'genre', id: 4, slug: 'jazz', parent: '' }, { taxonomy: 'secret', id: 5, slug: 's', parent: '' }];
    const r = buildRedirects(src([], { terms, authors: [{ login: 'admin' }] }), {
      targets, trailingSlashVariants: false, feedTarget: '/rss.xml', authorTarget: (l) => `/authors/${l}`,
      termTargets: { category: (s) => `/category/${s}`, post_tag: (s) => `/tags/${s}`, genre: (s) => `/genres/${s}` }, termBases: { genre: 'genre' },
    });
    const m = by(r.rules);
    expect(m['/category/news/tech/']).toBe('/category/tech'); expect(m['/tag/wp/']).toBe('/tags/wp'); expect(m['/genre/jazz/']).toBe('/genres/jazz');
    expect(m['/category/news/']).toBeUndefined(); // 旧 /category/news/ と新 /category/news は同じなので規則を作らない
    expect(m['/author/admin/']).toBe('/authors/admin'); expect(m['/feed/']).toBe('/rss.xml');
    expect(r.queryRules).toContainEqual({ query: 'feed=rss2', path: '/', destination: '/rss.xml' });
    expect(Object.keys(m).some((k) => k.includes('secret'))).toBe(false);
  });
  it('WXR の用語スラッグが %エンコード済みでも二重にエンコードしない(日本語のタグ)', () => {
    const terms = [{ taxonomy: 'post_tag', id: 1, slug: '%e6%a1%9c', parent: '' }];
    const m = by(buildRedirects(src([], { terms }), { targets, trailingSlashVariants: false, termTargets: { post_tag: (s) => `/tags/${s}` } }).rules);
    expect(m).toEqual({ '/tag/%E6%A1%9C/': '/tags/%e6%a1%9c', '/tag/桜/': '/tags/%e6%a1%9c' });
  });
  it('添付ファイルのページは親の投稿へ(または対象外)。アップロードのファイルは新しいメディアのパスへ', () => {
    const items = [it_({ id: 1, slug: 'hello', link: `${O}/hello/` }), it_({ id: 2, type: 'attachment', status: 'inherit', slug: 'photo', parentId: 1, link: `${O}/hello/photo/`, attachmentUrl: `${O}/wp-content/uploads/2026/05/photo.jpg` })];
    const r = buildRedirects(src(items), { targets, trailingSlashVariants: false, mediaPath: (u) => `/_emdash/api/media/file/${u.split('/').pop()}` });
    expect(by(r.rules)).toMatchObject({ '/hello/photo/': '/posts/hello', '/wp-content/uploads/2026/05/photo.jpg': '/_emdash/api/media/file/photo.jpg' });
    expect(buildRedirects(src(items), { targets, attachments: 'skip' }).rules.every((x) => !x.source.includes('photo/'))).toBe(true);
    const orphan = buildRedirects(src([items[1]!]), { targets }); expect(orphan.skipped[0]!.reason).toContain('添付ページ');
  });
  it('type が不正なら例外。同じ source は 1 件にまとめる', () => {
    expect(() => buildRedirects(src([]), { targets, type: 303 as never })).toThrow();
    const r = buildRedirects(src([it_({ id: 1, slug: 'a', link: `${O}/x/` }), it_({ id: 2, slug: 'b', link: `${O}/x/` })]), { targets, trailingSlashVariants: false });
    expect(r.rules).toHaveLength(1);
  });
});

describe('validateRules / flattenChains', () => {
  const rule = (source: string, destination: string, extra: Partial<RedirectRule> = {}): RedirectRule => ({ source, destination, type: 301, enabled: true, groupName: 'g', ...extra });
  it('EmDash が受け付けない形(// 始まり・.. ・改行・相対・type)と、自己・重複を検出', () => {
    const codes = (r: RedirectRule[]) => validateRules(r).map((i) => i.code);
    expect(codes([rule('//evil.com', '/a')])).toContain('invalid_path');
    expect(codes([rule('/a', '/../etc')])).toContain('invalid_path');
    expect(codes([rule('/a\nb', '/c')])).toContain('invalid_path');
    expect(codes([rule('a', '/b')])).toContain('invalid_path');
    expect(codes([rule('/a', '/b', { type: 303 as never })])).toContain('invalid_type');
    expect(codes([rule('/a', '/a')])).toContain('self');
    expect(validateRules([rule('/a', '/b'), rule('/a', '/c')])[0]!.message).toContain('別の移行先');
    expect(validateRules([rule('/a', '/b'), rule('/a', '/b')])[0]!.message).toContain('重複');
    expect(validateRules([rule('/a', '/b'), rule('/c', '/d')])).toEqual([]);
  });
  it('連鎖とループ(大文字小文字・末尾スラッシュ・%エンコードの違いは同じとみなす)。連鎖は最終の移行先にまとめる', () => {
    const chain = [rule('/a', '/b'), rule('/b/', '/C'), rule('/c', '/d')];
    expect(validateRules(chain).filter((i) => i.code === 'chain').map((i) => i.source)).toEqual(['/a', '/b/']);
    expect(flattenChains(chain).map((r) => r.destination)).toEqual(['/d', '/d', '/d']);
    const loop = [rule('/x', '/y'), rule('/y', '/x')];
    expect(validateRules(loop).some((i) => i.code === 'loop')).toBe(true);
    expect(flattenChains(loop)).toEqual([]);
  });
});

describe('出力形式と 404 の救済', () => {
  const rules: RedirectRule[] = [{ source: '/old/', destination: '/new', type: 301, enabled: true, groupName: 'WordPress migration' }, { source: '/a:b', destination: '/x', type: 301, enabled: true, groupName: 'g' }, { source: '/日記/', destination: '/posts/"q",1', type: 308, enabled: true, groupName: 'g' }];
  it('seed・Cloudflare の _redirects(: * 空白を含む source は除く)・CSV(カンマや引用符を引用)', () => {
    expect(toSeedRedirects(rules)[0]).toEqual({ source: '/old/', destination: '/new', type: 301, enabled: true, groupName: 'WordPress migration' });
    const cf = toCloudflareRedirects(rules);
    expect(cf.text).toBe('/old/ /new 301\n/日記/ /posts/"q",1 308\n'); expect(cf.skipped[0]!.path).toBe('/a:b');
    expect(toCsv(rules)).toContain('"/posts/""q"",1"');
  });
  it('404 ログ: 規則で救える・スラッグで救える・救えないものを件数順に', () => {
    const r = suggestFrom404s([{ path: '/OLD', count: 3 }, { path: '/blog/unknown-post/', count: 10 }, { path: '/zzz', count: 1 }, { path: '/%E6%97%A5%E8%A8%98/', count: 5 }], rules, new Map([['unknown-post', '/posts/unknown-post'], ['日記', '/posts/日記']]));
    expect(r.map((x) => [x.path, x.destination, x.via])).toEqual([['/blog/unknown-post/', '/posts/unknown-post', 'slug'], ['/%E6%97%A5%E8%A8%98/', '/posts/"q",1', 'rule'], ['/OLD', '/new', 'rule'], ['/zzz', null, null]]);
  });
});
