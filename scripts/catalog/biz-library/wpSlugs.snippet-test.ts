import { describe, expect, it } from 'vitest';
import { cleanSlug, planSlugs } from './wpSlugs';

const post = (id: number, slug: string, over = {}) => ({ id, type: 'post', slug, parentId: 0, ...over });
const collectionOf = (t: string) => (t === 'post' ? 'posts' : t === 'page' ? 'pages' : null);

describe('wpSlugs', () => {
  it('%エンコードされた日本語のスラッグをデコードする', () => {
    expect(cleanSlug('%e6%97%a5%e6%9c%ac%e8%aa%9e')).toEqual({ slug: '日本語', changes: ['decoded'] });
  });
  it('英字は小文字、URL に向かない文字（空白 / ? # % & = +）は - にして、連続・前後の - を除く', () => {
    expect(cleanSlug('Hello World')).toEqual({ slug: 'hello-world', changes: ['sanitized'] });
    expect(cleanSlug('a/b?c#d&e=f+g')).toMatchObject({ slug: 'a-b-c-d-e-f-g' });
    expect(cleanSlug('--x--y--').slug).toBe('x-y');
    expect(cleanSlug('already-fine')).toEqual({ slug: 'already-fine', changes: [] });
  });
  it('壊れた % エンコードはそのまま扱い、長さの上限（コードポイント単位）で切る', () => {
    expect(cleanSlug('100%').slug).toBe('100');
    expect(cleanSlug('あいうえお', 3).slug).toBe('あいう');
  });
  it('全件の計画: 重複には連番を付け、変更の理由を残す', () => {
    const plans = planSlugs([post(1, 'hello'), post(2, 'Hello'), post(3, 'hello')], collectionOf);
    expect(plans.map((p) => p.slug)).toEqual(['hello', 'hello-2', 'hello-3']);
    expect(plans[1]!.changes).toEqual(['sanitized', 'duplicate']);
    expect(plans[0]).toMatchObject({ collection: 'posts', original: 'hello', changes: [] });
  });
  it('id の小さいものから先にスラッグを確保する（入力の順に依らない）。出力は入力の順', () => {
    const plans = planSlugs([post(9, 'dup'), post(1, 'dup')], collectionOf);
    expect(plans.map((p) => [p.id, p.slug])).toEqual([[9, 'dup-2'], [1, 'dup']]);
  });
  it('移行先にすでにあるスラッグとも重複させない。コレクションが違えば重複ではない', () => {
    const existing = new Map([['posts', new Set(['hello'])]]);
    expect(planSlugs([post(1, 'hello')], collectionOf, { existing })[0]!.slug).toBe('hello-2');
    expect(planSlugs([post(1, 'about'), post(2, 'about', { type: 'page' })], collectionOf).map((p) => p.slug)).toEqual(['about', 'about']);
  });
  it('空のスラッグは 種類-id にする。対象外の種類は計画に含めない', () => {
    const plans = planSlugs([post(3, ''), post(4, 'x', { type: 'attachment' })], collectionOf);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ slug: 'post-3', changes: ['empty'] });
  });
  it('固定ページで重複したら、親のスラッグを先頭に付ける', () => {
    const pages = [post(1, 'about', { type: 'page' }), post(2, 'about', { type: 'page', parentId: 1 }), post(3, 'team', { type: 'page', parentId: 1 })];
    const plans = planSlugs(pages, collectionOf);
    expect(plans.map((p) => p.slug)).toEqual(['about', 'about-about', 'team']);
    expect(plans[1]!.changes).toEqual(['parent_prefix']);
  });
});
