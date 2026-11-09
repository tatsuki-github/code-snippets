import { describe, expect, it } from 'vitest';
import { cleanSlug, planSlugs } from '../scripts/catalog/biz-library/wpSlugs';

describe('cleanSlug', () => {
  it('%エンコードの日本語スラッグをデコード(大文字小文字どちらの 16 進でも)。ASCII は小文字', () => {
    expect(cleanSlug('%e6%97%a5%e8%a8%98')).toEqual({ slug: '日記', changes: ['decoded'] });
    expect(cleanSlug('%E6%97%A5%E8%A8%98-2026')).toEqual({ slug: '日記-2026', changes: ['decoded'] });
    expect(cleanSlug('Hello-World')).toEqual({ slug: 'hello-world', changes: ['sanitized'] });
    expect(cleanSlug('hello')).toEqual({ slug: 'hello', changes: [] });
  });
  it('URL として問題のある文字は - に。連続・前後の - は整理。NFC に正規化(濁点が別の文字のカタカナ)', () => {
    expect(cleanSlug('a b/c?d#e&g=h+i').slug).toBe('a-b-c-d-e-g-h-i');
    expect(cleanSlug('x%25y').slug).toBe('x-y'); // %25（%）はデコード後に - になる
    expect(cleanSlug('--x--').slug).toBe('x');
    expect(cleanSlug('バ').slug).toBe('バ'); // ハ + 濁点 → バ
    expect(cleanSlug('a\u0000b\u007fc').slug).toBe('a-b-c');
  });
  it('壊れた %エンコードはそのまま(例外にしない)。長さの上限は文字数(サロゲートペアを割らない)', () => {
    expect(cleanSlug('%E3%81').slug).toBe('e3-81'); // UTF-8 として不正 → デコードせず、% を - に
    expect(cleanSlug('😀'.repeat(300), 200).slug).toBe('😀'.repeat(200));
    expect(cleanSlug('').slug).toBe('');
  });
});

describe('planSlugs', () => {
  const col = (t: string) => (t === 'post' ? 'posts' : t === 'page' ? 'pages' : null);
  const plan = (items: Parameters<typeof planSlugs>[0], o?: Parameters<typeof planSlugs>[2]) => planSlugs(items, col, o).map((p) => [p.id, p.slug, p.changes.join('+')]);
  it('空のスラッグは 種類-id。コレクション対象外は含めない', () => {
    expect(plan([{ id: 5, type: 'post', slug: '', parentId: 0 }, { id: 6, type: 'attachment', slug: 'x', parentId: 0 }])).toEqual([[5, 'post-5', 'empty']]);
  });
  it('同じコレクションで重複したら id の小さい順に確保し、後から来るほうに -2。投稿タイプが違えば別', () => {
    expect(plan([{ id: 2, type: 'post', slug: 'a', parentId: 0 }, { id: 1, type: 'post', slug: 'a', parentId: 0 }, { id: 3, type: 'post', slug: 'a', parentId: 0 }, { id: 4, type: 'page', slug: 'a', parentId: 0 }]))
      .toEqual([[2, 'a-2', 'duplicate'], [1, 'a', ''], [3, 'a-3', 'duplicate'], [4, 'a', '']]);
  });
  it('階層のある固定ページの同名は親のスラッグを先頭に。日本語のデコード後に重複する場合も検出', () => {
    const r = plan([{ id: 1, type: 'page', slug: 'company', parentId: 0 }, { id: 5, type: 'page', slug: 'team', parentId: 0 }, { id: 2, type: 'page', slug: 'about', parentId: 1 }, { id: 3, type: 'page', slug: 'about', parentId: 5 }, { id: 4, type: 'page', slug: 'about', parentId: 5 }]);
    expect(r).toEqual([[1, 'company', ''], [5, 'team', ''], [2, 'about', ''], [3, 'team-about', 'parent_prefix'], [4, 'about-2', 'duplicate']]);
    expect(plan([{ id: 1, type: 'post', slug: '%e6%97%a5%e8%a8%98', parentId: 0 }, { id: 2, type: 'post', slug: '日記', parentId: 0 }])).toEqual([[1, '日記', 'decoded'], [2, '日記-2', 'duplicate']]);
  });
  it('移行先にすでにあるスラッグとも重ならない', () => {
    expect(plan([{ id: 1, type: 'post', slug: 'hello', parentId: 0 }], { existing: new Map([['posts', new Set(['hello', 'hello-2'])]]) })).toEqual([[1, 'hello-3', 'duplicate']]);
  });
});
