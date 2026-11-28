import { describe, expect, it } from 'vitest';
import { compareJa, indexHeading, sortJa, sortKey } from './jaSort';

describe('jaSort', () => {
  it('自然順: file2 < file10、全角数字も同じ', () => {
    expect(['file10', 'file2', 'file1'].sort(compareJa)).toEqual(['file1', 'file2', 'file10']);
    expect(['第１０回', '第２回', '第１回'].sort(compareJa)).toEqual(['第１回', '第２回', '第１０回']);
  });
  it('五十音順: あ < か < さ。濁点つきは清音の近く', () => {
    expect(['さ', 'か', 'あ', 'た'].sort(compareJa)).toEqual(['あ', 'か', 'さ', 'た']);
    expect(['さ', 'が', 'か', 'あ'].sort(compareJa)).toEqual(['あ', 'か', 'が', 'さ']);
  });
  it('ひらがな・カタカナ・半角カナ・全角英数を同列に並べる（鍵の正規化）', () => {
    expect(sortKey('ＡＢＣ　カナ')).toBe('abc かな');
    expect(sortKey('ｶﾞｷﾞ')).toBe('がぎ');
    expect(['ウ', 'い', 'ｱ'].sort(compareJa)).toEqual(['ｱ', 'い', 'ウ']);
  });
  it('同じ鍵は元の表記で決定的に（比較は反対称）', () => {
    expect(compareJa('あ', 'ア')).toBe(compareJa('あ', 'ア'));
    expect(compareJa('あ', 'ア') + compareJa('ア', 'あ')).toBe(0);
    expect(compareJa('a', 'a')).toBe(0);
  });
  it('漢字は読みで並べる。読みが無い項目は表記で比べる。安定・元の配列は変えない', () => {
    const people = [{ n: '佐藤', k: 'さとう' }, { n: '青木', k: 'あおき' }, { n: '鈴木', k: 'すずき' }, { n: 'Smith' }];
    const out = sortJa(people, { text: (p) => p.n, reading: (p) => p.k });
    expect(out.slice(1).map((p) => p.n)).toEqual(['青木', '佐藤', '鈴木']);
    expect(people[0]!.n).toBe('佐藤'); // 非破壊
    const same = [{ n: 'b', k: 'あ' }, { n: 'a', k: 'あ' }];
    expect(sortJa(same, { text: (p) => p.n, reading: (p) => p.k }).map((p) => p.n)).toEqual(['b', 'a']); // 同じ読みは元の順
    expect(sortJa(['b', 'a', 'c'], { text: (x) => x, desc: true })).toEqual(['c', 'b', 'a']);
  });
  it('索引の見出し: 行・A〜Z・0-9・その他', () => {
    expect(indexHeading('あおき')).toBe('あ行');
    expect(indexHeading('さとう')).toBe('さ行');
    expect(indexHeading('ガイド')).toBe('か行'); // 濁点は清音の行
    expect(indexHeading('ヂ')).toBe('た行');
    expect(indexHeading('やまだ')).toBe('や行');
    expect(indexHeading('ろく')).toBe('ら行');
    expect(indexHeading('わたし')).toBe('わ行');
    expect(indexHeading('ん')).toBe('わ行');
    expect(indexHeading('apple')).toBe('A');
    expect(indexHeading('１番')).toBe('0-9');
    expect(indexHeading('漢字')).toBe('その他');
    expect(indexHeading('')).toBe('その他');
  });
});
