import { describe, expect, it } from 'vitest';
import { compareInventories, normalizeKeySlug, wpStatusToEmdash, type Entry } from '../scripts/catalog/biz-library/inventoryDiff';

const NOW = new Date('2026-11-09T00:00:00Z');
describe('wpStatusToEmdash（公式ドキュメントの対応）', () => {
  it('publish→published、draft・pending・private・trash・不明→draft、future は未来なら scheduled・過去/日付なしなら draft', () => {
    const s = (st: string, d: string | null = null) => wpStatusToEmdash(st, d, NOW);
    expect([s('publish'), s('draft'), s('pending'), s('private'), s('trash'), s('weird'), s('inherit')]).toEqual(['published', 'draft', 'draft', 'draft', 'draft', 'draft', 'draft']);
    expect(s('future', '2026-12-01T00:00:00Z')).toBe('scheduled'); expect(s('future', '2026-01-01T00:00:00Z')).toBe('draft'); expect(s('future')).toBe('draft');
    expect(s('future', '2026-11-09T00:00:00Z')).toBe('draft'); // ちょうど今は未来ではない
  });
});
describe('normalizeKeySlug', () => {
  it('%エンコード(大文字小文字)とデコード済み、NFC でない濁点、大文字が同じ記事になる', () => {
    const a = normalizeKeySlug('%E3%83%8F%E3%82%99'); // ハ + 濁点
    expect(a).toBe('バ'); expect(normalizeKeySlug('%e3%83%90')).toBe('バ'); expect(normalizeKeySlug('Hello')).toBe('hello'); expect(normalizeKeySlug('%E3%81')).toBe('%e3%81');
  });
});
describe('compareInventories', () => {
  const src: Entry[] = [
    { group: 'posts', slug: 'a', status: 'published', date: '2026-05-01T00:00:00Z' }, { group: 'posts', slug: '%e6%97%a5%e8%a8%98', status: 'published', date: '2026-05-02T00:00:00Z' },
    { group: 'posts', slug: 'draft1', status: 'draft' }, { group: 'pages', slug: 'about', status: 'published' }, { group: 'posts', slug: 'lost', status: 'published' },
  ];
  it('完全に一致すれば ok。件数はコレクションごと', () => {
    const d = compareInventories(src, src.map((e) => ({ ...e, slug: e.slug === '%e6%97%a5%e8%a8%98' ? '日記' : e.slug })));
    expect(d.ok).toBe(true); expect(d.counts).toEqual({ posts: { source: 4, target: 4 }, pages: { source: 1, target: 1 } });
  });
  it('足りない・余分・状態の違い・日付の違い(許容差 60 秒)・移行先の重複', () => {
    const tgt: Entry[] = [
      { group: 'posts', slug: 'a', status: 'draft', date: '2026-05-01T00:00:30Z' }, // 状態の違い。日付は許容内
      { group: 'posts', slug: '日記', status: 'published', date: '2026-05-02T09:00:00Z' }, // 日付が 9 時間ずれ(タイムゾーン取り違え)
      { group: 'posts', slug: 'draft1', status: 'draft' }, { group: 'posts', slug: 'draft1', status: 'draft' }, // 重複
      { group: 'pages', slug: 'about', status: 'published' }, { group: 'pages', slug: 'extra', status: 'published' },
    ];
    const d = compareInventories(src, tgt);
    expect(d.ok).toBe(false);
    expect(d.missing.map((e) => e.slug)).toEqual(['lost']); expect(d.extra.map((e) => e.slug)).toEqual(['extra']);
    expect(d.statusMismatch).toEqual([{ key: 'posts/a', source: 'published', target: 'draft' }]);
    expect(d.dateMismatch).toEqual([{ key: 'posts/日記', source: '2026-05-02T00:00:00Z', target: '2026-05-02T09:00:00Z', diffSec: 32400 }]);
    expect(d.duplicatesInTarget).toEqual([{ key: 'posts/draft1', count: 2 }]);
  });
  it('ロケールは別の記事。状態・日付の比較は止められる。余分だけなら ok のまま', () => {
    const d = compareInventories([{ group: 'posts', slug: 'a', locale: 'ja' }], [{ group: 'posts', slug: 'a', locale: 'en' }]);
    expect(d.missing).toHaveLength(1); expect(d.extra).toHaveLength(1);
    const e = compareInventories([{ group: 'posts', slug: 'a', status: 'published', date: '2026-01-01T00:00:00Z' }], [{ group: 'posts', slug: 'a', status: 'draft', date: '2026-02-01T00:00:00Z' }, { group: 'posts', slug: 'z' }], { ignoreStatus: true, ignoreDate: true });
    expect(e.ok).toBe(true); expect(e.extra).toHaveLength(1);
    expect(compareInventories([], []).ok).toBe(true);
  });
});
