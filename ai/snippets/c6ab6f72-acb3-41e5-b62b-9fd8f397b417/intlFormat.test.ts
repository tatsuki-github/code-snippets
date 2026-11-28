import { describe, expect, it } from 'vitest';

// next-intl の ESM は 'next/server' などを拡張子なしで import するので、vitest.config に server: { deps: { inline: ['next-intl'] } } が必要。
const { createFormatter } = await import('next-intl');
const { createAppFormat, toDate } = await import('./intlFormat');

const fmt = (locale: 'ja' | 'en', opts = {}) => createAppFormat(createFormatter({ locale, timeZone: 'Asia/Tokyo' }), opts);
const ja = fmt('ja');
const en = fmt('en');
// 2026-11-28 09:05 JST
const at = new Date('2026-11-28T00:05:00Z');

describe('toDate', () => {
  it('Date・ミリ秒・ISO 文字列を受け、不正なら null', () => {
    expect(toDate('2026-11-28T00:05:00Z')?.getTime()).toBe(at.getTime());
    expect(toDate(at.getTime())?.getTime()).toBe(at.getTime());
    expect(toDate('not a date')).toBeNull();
    expect(toDate(null)).toBeNull();
    expect(toDate('')).toBeNull();
  });
});

describe('日付と時刻', () => {
  it('タイムゾーン（Asia/Tokyo）と言語に従う', () => {
    expect(ja.date(at)).toBe('2026/11/28');
    expect(ja.time(at)).toBe('09:05');
    expect(ja.dateTime('2026-11-28T00:05:00Z')).toBe('2026/11/28 09:05');
    expect(ja.longDate(at)).toBe('2026年11月28日(土)');
    expect(en.date(at)).toBe('11/28/2026');
  });
  it('値がない・不正なら fallback', () => {
    expect(ja.date(undefined)).toBe('—');
    expect(fmt('ja', { fallback: '-' }).dateTime('xx')).toBe('-');
  });
  it('期間は前後が逆でも並べ替える', () => {
    const a = ja.range('2026-11-28T00:00:00Z', '2026-12-03T00:00:00Z');
    expect(a).toContain('2026/11/28');
    expect(ja.range('2026-12-03T00:00:00Z', '2026-11-28T00:00:00Z')).toBe(a);
    expect(ja.range(null, at)).toBe('—');
  });
});

describe('相対時刻', () => {
  it('now を基準に相対で出し、maxRelativeDays を超えたら日付', () => {
    expect(ja.relative(new Date(at.getTime() - 3 * 60_000), at)).toBe('3 分前');
    expect(en.relative(new Date(at.getTime() + 2 * 86_400_000), at)).toBe('in 2 days');
    expect(ja.relative('2025-01-12T03:00:00Z', at)).toBe('2025/01/12');
    expect(fmt('ja', { maxRelativeDays: Infinity }).relative('2025-11-28T00:05:00Z', at)).toBe('1 年前');
    expect(ja.relative('bad', at)).toBe('—');
  });
});

describe('数値', () => {
  it('小数・整数・比率・通貨・短縮・ファイルの大きさ', () => {
    expect(ja.number(1234.567)).toBe('1,234.57');
    expect(ja.integer(1234.5)).toBe('1,235');
    expect(ja.percent(0.125)).toBe('12.5%');
    expect(ja.currency(1234)).toBe('￥1,234');
    expect(en.currency(12.5, 'USD')).toBe('$12.50');
    expect(ja.compact(12_345)).toBe('1.2万');
    expect(en.compact(12_345)).toBe('12.3K');
    expect(en.bytes(1536)).toBe('1.5 kB');
    expect(en.bytes(512)).toBe('512 byte');
    expect(ja.number(Number.NaN)).toBe('—');
    expect(ja.bytes(-1)).toBe('—');
    expect(ja.integer(12345678901234567890n)).toBe('12,345,678,901,234,567,890');
  });
  it('並べ方', () => {
    expect(en.list(['A', 'B', 'C'])).toBe('A, B, and C');
    expect(en.list(['A', 'B'], 'or')).toBe('A or B');
    expect(ja.list(['A', 'B', 'C'])).toBe('A、B、C');
    expect(ja.list([])).toBe('—');
  });
});
