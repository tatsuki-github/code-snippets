import { describe, expect, it } from 'vitest';
import { compareInventories, normalizeKeySlug, prettyKey, wpStatusToEmdash } from './inventoryDiff';

const e = (slug: string, over = {}) => ({ group: 'post', slug, status: 'published', date: '2026-01-01T00:00:00Z', ...over });

describe('inventoryDiff', () => {
  it('WordPress の状態の対応: publish→published、draft など→draft、未来の future→scheduled', () => {
    const now = new Date('2026-06-01T00:00:00Z');
    expect(wpStatusToEmdash('publish', null, now)).toBe('published');
    for (const s of ['draft', 'pending', 'private', 'trash', 'weird']) expect(wpStatusToEmdash(s, null, now), s).toBe('draft');
    expect(wpStatusToEmdash('future', '2026-07-01T00:00:00Z', now)).toBe('scheduled');
    expect(wpStatusToEmdash('future', '2026-05-01T00:00:00Z', now)).toBe('draft');
    expect(wpStatusToEmdash('future', null, now)).toBe('draft');
  });
  it('スラッグの照合用の正規形: %エンコードを戻し、NFC・小文字にする（壊れたエンコードはそのまま）', () => {
    expect(normalizeKeySlug('%E6%97%A5%E6%9C%AC')).toBe('日本');
    expect(normalizeKeySlug(' ABC ')).toBe('abc');
    expect(normalizeKeySlug('%E6')).toBe('%e6');
    expect(normalizeKeySlug('é')).toBe('é');
  });
  it('すべて一致すれば ok。件数をグループごとに数える', () => {
    const d = compareInventories([e('a'), e('b')], [e('a'), e('b')]);
    expect(d.ok).toBe(true);
    expect(d.counts).toEqual({ post: { source: 2, target: 2 } });
  });
  it('足りない記事は missing、余分は extra（余分だけなら ok のまま）', () => {
    const d = compareInventories([e('a'), e('b')], [e('a'), e('z')]);
    expect(d.missing.map((x) => x.slug)).toEqual(['b']);
    expect(d.extra.map((x) => x.slug)).toEqual(['z']);
    expect(d.ok).toBe(false);
    expect(compareInventories([e('a')], [e('a'), e('z')]).ok).toBe(true);
  });
  it('エンコード済みとデコード済みのスラッグ、大文字小文字の違いは同じ記事とみなす', () => {
    expect(compareInventories([e('%E6%97%A5%E6%9C%AC')], [e('日本')]).ok).toBe(true);
    expect(compareInventories([e('Hello')], [e('hello')]).ok).toBe(true);
  });
  it('状態の違いを報告する（ignoreStatus で無視できる）', () => {
    const d = compareInventories([e('a')], [e('a', { status: 'draft' })]);
    expect(d.statusMismatch).toEqual([{ key: 'post/a', source: 'published', target: 'draft' }]);
    expect(d.ok).toBe(false);
    expect(compareInventories([e('a')], [e('a', { status: 'draft' })], { ignoreStatus: true }).ok).toBe(true);
  });
  it('日付の違いは許容差（既定 60 秒）を超えたときだけ報告する', () => {
    expect(compareInventories([e('a')], [e('a', { date: '2026-01-01T00:00:30Z' })]).ok).toBe(true);
    const d = compareInventories([e('a')], [e('a', { date: '2026-01-01T00:02:00Z' })]);
    expect(d.dateMismatch).toEqual([{ key: 'post/a', source: '2026-01-01T00:00:00Z', target: '2026-01-01T00:02:00Z', diffSec: 120 }]);
    expect(compareInventories([e('a')], [e('a', { date: '2026-01-01T00:02:00Z' })], { dateToleranceSec: 300 }).ok).toBe(true);
    expect(compareInventories([e('a')], [e('a', { date: '2030-01-01T00:00:00Z' })], { ignoreDate: true }).ok).toBe(true);
  });
  it('移行先の重複は ok を落とし、移行元の重複は報告だけ', () => {
    const t = compareInventories([e('a')], [e('a'), e('a')]);
    expect(t.duplicatesInTarget).toEqual([{ key: 'post/a', count: 2 }]);
    expect(t.ok).toBe(false);
    const s = compareInventories([e('a'), e('a')], [e('a')]);
    expect(s.duplicatesInSource).toEqual([{ key: 'post/a', count: 2 }]);
    expect(s.ok).toBe(true);
  });
  it('言語・グループが違えば別の記事。キーの表示は 種類(言語)/スラッグ', () => {
    expect(compareInventories([e('a', { locale: 'ja' })], [e('a', { locale: 'en' })]).missing).toHaveLength(1);
    expect(compareInventories([e('a')], [e('a', { group: 'page' })]).missing).toHaveLength(1);
    expect(prettyKey('post:ja:a:b')).toBe('post(ja)/a:b');
    expect(prettyKey('post::a')).toBe('post/a');
  });
});
