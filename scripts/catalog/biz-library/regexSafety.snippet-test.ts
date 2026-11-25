import { describe, expect, it } from 'vitest';
import { analyzeRegex, compileUserRegex, escapeRegExp, RegexParseError, testLimited, UnsafeRegexError } from './regexSafety';

const kinds = (re: RegExp | string) => analyzeRegex(re).map((x) => `${x.level}:${x.kind}`);

describe('analyzeRegex', () => {
  it.each([
    [/^(a+)+$/, 'high:nested-quantifier'],
    [/^(a*)*$/, 'high:nested-quantifier'],
    [/^(\w+\s?)*$/, 'high:nested-quantifier'],
    [/^([a-zA-Z0-9]+\.?)+@/, 'high:nested-quantifier'],
    [/(x+x+)+y/, 'high:nested-quantifier'],
    [/^(a|a)*$/, 'high:overlapping-alternation'],
    [/^(a|ab)*$/, 'high:overlapping-alternation'],
    [/^(\d|\w)+$/, 'high:overlapping-alternation'],
    [/^(?:.|\s)*x/, 'high:overlapping-alternation'],
  ])('指数的に遅くなる形: %s', (re, kind) => {
    expect(kinds(re)).toContain(kind);
  });
  it.each([
    [/^\d+\d+$/, 'medium:adjacent-quantifiers'],
    [/.*.*=x/, 'medium:adjacent-quantifiers'],
    [/^\s*[a-z]*\s*$/, 'medium:adjacent-quantifiers'], // 間の [a-z]* は空にできるので、空白の並びを前後の \s* で分け合える
    [/^\s*\s*$/, 'medium:adjacent-quantifiers'],
    [/^\w+@\w+\.\w+$/, null],
  ])('並んだ繰り返し: %s', (re, kind) => {
    if (kind) expect(kinds(re)).toContain(kind);
    else expect(kinds(re)).toEqual([]);
  });
  it.each([
    /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i,
    /^\d{3}-\d{4}$/,
    /^(\d+-)+\d+$/, // 区切りの - が数字と重ならないので安全
    /^(ab)+$/,
    /^(a{1,3})+$/, // 内側の上限が小さい
    /^([a-c]+,)*[a-c]+$/,
    /^(?:https?:\/\/)?[\w.-]+(?:\/[\w.-]*)*$/,
    /^\p{L}+$/u,
    /^(?<year>\d{4})-(?<m>\d{2})$/,
    /(?=.*\d)(?=.*[a-z]).{8,}/,
  ])('安全な形は指摘しない: %s', (re) => {
    expect(kinds(re)).toEqual([]);
  });
  it('指摘した形は実際に遅い（小さな入力で確かめる）', () => {
    const slow = /^(a+)+$/;
    const t0 = performance.now();
    slow.test('a'.repeat(22) + '!');
    const slowMs = performance.now() - t0;
    const t1 = performance.now();
    /^a+$/.test('a'.repeat(22) + '!');
    expect(slowMs).toBeGreaterThan((performance.now() - t1) * 20);
  });
  it('大文字小文字を区別しない指定でも重なりを見る', () => {
    expect(kinds(/^(a|A)+$/)).toEqual([]);
    expect(kinds(/^(a|A)+$/i)).toContain('high:overlapping-alternation');
  });
  it('壊れたパターン', () => {
    expect(() => analyzeRegex('(a')).toThrow(RegexParseError);
    expect(() => analyzeRegex('[a')).toThrow(RegexParseError);
    expect(() => analyzeRegex('a)')).toThrow(RegexParseError);
    expect(() => analyzeRegex('*a')).toThrow(RegexParseError);
  });
});

describe('compileUserRegex / escapeRegExp / testLimited', () => {
  it('安全なものはコンパイルし、危険なものは理由つきで拒否', () => {
    expect(compileUserRegex('^ERR-\\d{4}$', { flags: 'ig' }).flags).toBe('i'); // g / y は外す（lastIndex の罠）
    expect(() => compileUserRegex('(a+)+$')).toThrow(UnsafeRegexError);
    expect(() => compileUserRegex('\\d+\\d+')).toThrow(/重なる繰り返し/);
    expect(compileUserRegex('\\d+\\d+', { allowMedium: true })).toBeInstanceOf(RegExp);
    expect(() => compileUserRegex('(a)\\1')).toThrow(/後方参照/);
    expect(() => compileUserRegex('(?=a)a')).toThrow(/先読み/);
    expect(() => compileUserRegex('a'.repeat(201))).toThrow(/長すぎる/);
    expect(() => compileUserRegex('[')).toThrow(RegexParseError);
  });
  it('escapeRegExp は記号をそのまま探せるようにする', () => {
    const q = 'a.b*(c)?[d]^$|{1}\\/-';
    expect(new RegExp(escapeRegExp(q)).test(`xx${q}yy`)).toBe(true);
    expect(new RegExp(`^${escapeRegExp('a.b')}$`).test('axb')).toBe(false);
    expect(analyzeRegex(escapeRegExp('(a+)+'))).toEqual([]);
  });
  it('testLimited は長すぎる入力を照合しない', () => {
    expect(testLimited(/a/g, 'xa')).toBe(true);
    expect(testLimited(/a/g, 'xa')).toBe(true); // lastIndex を戻すので 2 回目も true
    expect(() => testLimited(/a/, 'a'.repeat(11), 10)).toThrow(RangeError);
  });
});
