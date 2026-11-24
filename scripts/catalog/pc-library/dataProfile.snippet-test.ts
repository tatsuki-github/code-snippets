import { describe, expect, it } from 'vitest';
import { classify, formatProfile, patternOf, profile } from './dataProfile';

describe('classify / patternOf', () => {
  it('値の型を推定する（先頭 0 と 16 桁超は数値にしない）', () => {
    expect(['12', '-3', '0', '3.14', 'true', '2024/4/1', '2024-04-01T09:00:00+09:00', 'a@b.jp', 'https://x.jp/a', 'abc', '', 'N/A', null].map(classify)).toEqual(['integer', 'integer', 'integer', 'number', 'boolean', 'date', 'datetime', 'email', 'url', 'string', 'empty', 'empty', 'empty']);
    expect(classify('0123')).toBe('string');
    expect(classify('12345678901234567')).toBe('string'); // 17 桁
    expect(classify(1.5)).toBe('number');
    expect(classify(NaN)).toBe('string');
    expect(classify('2024/13/01')).toBe('string');
  });
  it('値の形を作り、長い連続は省略する', () => {
    expect(patternOf('060-0001')).toBe('999-9999');
    expect(patternOf('AB-12x')).toBe('AA-99a');
    expect(patternOf('山田タロウ')).toBe('あああああ'); // 5 文字までは省略しない
    expect(patternOf('ヤマダタロウ')).toBe('あ{6}');
    expect(patternOf('4111111111111111')).toBe('9{16}');
  });
});

describe('profile', () => {
  it('列ごとの欠損・種類・最頻値・数値の統計・注意すべき値', () => {
    const rows = [
      { zip: '0600001', amount: '100', note: 'a' },
      { zip: '1000001', amount: '300', note: ' a' },
      { zip: '1000001', amount: '', note: 'b\u0007' },
      { zip: '5300001', amount: '200', note: '１２' },
    ];
    const p = profile(rows);
    const col = (n: string) => p.columns.find((c) => c.name === n)!;
    expect(p.rows).toBe(4);
    expect(col('zip')).toMatchObject({ inferredType: 'string', distinct: 3, top: [{ value: '1000001', count: 2 }, { value: '0600001', count: 1 }, { value: '5300001', count: 1 }], issues: { leadingZero: 1 } });
    expect(col('amount')).toMatchObject({ inferredType: 'integer', missing: 1, missingRate: 0.25, numeric: { min: 100, max: 300, mean: 200, stddev: 100 } });
    expect(col('note').issues).toEqual({ leadingTrailingSpace: 1, fullWidthDigits: 1, controlChars: 1, leadingZero: 0 });
    expect(col('note').length).toEqual({ min: 1, max: 2 });
    expect(formatProfile(p)).toMatch(/^4 行 × 3 列\nzip: string/);
  });

  it('混ざった型は 95% ルールで決め、途中から現れた列はそれまでを欠損に数える', () => {
    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < 100; i++) rows.push({ v: i < 97 ? String(i) : 'x', d: i % 2 ? '2024-01-01' : '2024-01-01 10:00' });
    rows.push({ v: '1.5', extra: 'late' });
    const p = profile(rows);
    expect(p.columns.find((c) => c.name === 'v')!.inferredType).toBe('number');
    expect(p.columns.find((c) => c.name === 'd')!.inferredType).toBe('datetime');
    expect(p.columns.find((c) => c.name === 'extra')).toMatchObject({ count: 101, missing: 100 });
    const mixed = profile([{ a: '1' }, { a: 'x' }, { a: 'y' }]);
    expect(mixed.columns[0]!.inferredType).toBe('string');
    expect(profile([{ a: null }]).columns[0]!.inferredType).toBe('empty');
  });

  it('種類が上限を超えたら「以上」とし、数値の統計は桁落ちしない', () => {
    const rows = (function* () {
      for (let i = 0; i < 5000; i++) yield { id: String(i), big: String(1e9 + (i % 2)) };
    })();
    const p = profile(rows, { distinctLimit: 100 });
    expect(p.columns[0]).toMatchObject({ distinct: 100, distinctIsLowerBound: true });
    expect(p.columns[1]!.numeric!.mean).toBeCloseTo(1e9 + 0.5, 6);
    expect(p.columns[1]!.numeric!.stddev).toBeCloseTo(0.50005, 4);
  });
});
