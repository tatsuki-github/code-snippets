import { describe, expect, it } from 'vitest';
import { selectAcceptLanguage } from './acceptLanguage';

describe('acceptLanguage', () => {
  it('q 値の高い順に、対応言語から選ぶ', () => {
    expect(selectAcceptLanguage('fr;q=0.9, ja;q=0.8, en;q=0.5', ['en', 'ja'])).toBe('ja');
    expect(selectAcceptLanguage('ja,en;q=0.5', ['en', 'ja'])).toBe('ja');
  });
  it('指定が地域つきなら、地域なしの対応言語には一致しない（RFC 4647 の基本フィルタリング）。q が同じなら具体的な指定が先', () => {
    expect(selectAcceptLanguage('en-US', ['ja', 'en'])).toBeNull();
    expect(selectAcceptLanguage('en-US,en;q=0.9', ['en', 'en-US'])).toBe('en-US');
  });
  it('対応言語が地域つきなら、地域なしの指定に一致する（en → en-GB）', () => {
    expect(selectAcceptLanguage('en', ['ja', 'en-GB'])).toBe('en-GB');
  });
  it('q=0 は除外し、* は残りに適用する', () => {
    expect(selectAcceptLanguage('en;q=0, *;q=0.1', ['en', 'ja'])).toBe('ja');
    expect(selectAcceptLanguage('en;q=0', ['en'])).toBeNull();
  });
  it('一致が無ければ null、ヘッダが無ければ先頭の対応言語', () => {
    expect(selectAcceptLanguage('fr', ['en', 'ja'])).toBeNull();
    expect(selectAcceptLanguage(null, ['ja', 'en'])).toBe('ja');
    expect(selectAcceptLanguage('  ', ['ja'])).toBe('ja');
    expect(selectAcceptLanguage(null, [])).toBeNull();
  });
  it('壊れた項目は無視し、長すぎるヘッダは null、不正な対応言語は例外', () => {
    expect(selectAcceptLanguage('!!!, ja', ['ja'])).toBe('ja');
    expect(selectAcceptLanguage('ja,' + 'x'.repeat(5000), ['ja'])).toBeNull();
    expect(() => selectAcceptLanguage('ja', ['j a'])).toThrow(TypeError);
  });
});
