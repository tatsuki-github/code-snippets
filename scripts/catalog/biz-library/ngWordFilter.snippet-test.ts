import { describe, expect, it } from 'vitest';
import { NgWordFilter, postingRate } from './ngWordFilter';

const f = new NgWordFilter(['ばか', 'spam', 'クソ']);

describe('ngWordFilter', () => {
  it('ひらがな・カタカナ・全角半角・大文字小文字の揺れを吸収', () => {
    for (const t of ['ばか', 'バカ', 'ﾊﾞｶ', 'ばか！', 'くそ', 'ｸｿ', 'ＳＰＡＭ', 'Spam']) expect(f.has(t), t).toBe(true);
  });
  it('記号・空白・ゼロ幅文字を挟んだ回避を検出', () => {
    for (const t of ['ば.か', 'ば か', 'ば　か', 'ば​か', 'ば・か', 'b.a.d spam'.replace('b.a.d ', ''), 's p a m', 's.p.a.m']) expect(f.has(t), t).toBe(true);
  });
  it('英単語は単語境界で判定（spamming・myspam は対象外、記号で区切られた spam は対象）', () => {
    expect(f.has('spamming')).toBe(false);
    expect(f.has('myspam')).toBe(false);
    expect(f.has('this is spam!')).toBe(true);
    expect(f.has('spam, eggs')).toBe(true);
  });
  it('無関係な文は対象外', () => {
    for (const t of ['こんにちは', 'ありがとうございます', 'バナナ', '']) expect(f.has(t), t).toBe(false);
  });
  it('一致位置は元の文字列の範囲。回避の記号を含む範囲になる', () => {
    expect(f.find('この ば.か な人')).toEqual([{ word: 'ばか', start: 3, end: 6 }]);
    expect(f.find('バカ')).toEqual([{ word: 'ばか', start: 0, end: 2 }]);
    expect(f.find('ﾊﾞｶ')).toEqual([{ word: 'ばか', start: 0, end: 3 }]); // 半角の濁点まで含む
    expect(f.mask('ﾊﾞｶだ')).toBe('＊＊＊だ');
  });
  it('マスク: 元の文字数ぶん置き換え、重なる一致はまとめる', () => {
    expect(f.mask('この ば.か な人')).toBe('この ＊＊＊ な人');
    expect(f.mask('クソ、バカ')).toBe('＊＊、＊＊');
    expect(f.mask('問題なし')).toBe('問題なし');
    expect(f.mask('spam', '*')).toBe('****');
  });
  it('サロゲートペア（絵文字）が混ざっても位置がずれない', () => {
    expect(f.mask('😀ばか😀')).toBe('😀＊＊😀');
  });
  it('記号だけの語は登録できない', () => {
    expect(() => new NgWordFilter(['...'])).toThrow();
  });
  it('連投: 投稿間隔の下限と、同じ内容の連続', () => {
    expect(postingRate([], 1000, { minIntervalMs: 5000 })).toEqual({ ok: true });
    expect(postingRate([{ at: 0, text: 'a' }], 3000, { minIntervalMs: 5000 })).toEqual({ ok: false, reason: 'too_fast', retryAfterMs: 2000 });
    expect(postingRate([{ at: 0, text: 'a' }], 5000, { minIntervalMs: 5000 })).toEqual({ ok: true });
    const same = [{ at: 0, text: 'こんにちは！' }, { at: 10000, text: 'ｺﾝﾆﾁﾊ' }, { at: 20000, text: 'こんにちは' }];
    expect(postingRate(same, 40000, { minIntervalMs: 5000, maxSame: 3 })).toEqual({ ok: false, reason: 'duplicate' });
    expect(postingRate(same.slice(1), 40000, { minIntervalMs: 5000, maxSame: 3 })).toEqual({ ok: true });
  });
});
