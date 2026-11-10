
import { describe, expect, it } from 'vitest';
import { halfKanaToFull, hiraganaToKatakana, isKatakana, katakanaToHiragana, normalizeForSearch, toFullWidthAscii, toHalfWidthAscii, foldSmallKana, normalizeCompanyName, normalizePayerName } from './kana';

describe('kana', () => {
  it('全角/半角英数と空白', () => {
    expect(toHalfWidthAscii('ＡＢＣ１２３！　～')).toBe('ABC123! ~');
    expect(toFullWidthAscii('ABC123! ~')).toBe('ＡＢＣ１２３！　～');
    expect(toHalfWidthAscii('あいう')).toBe('あいう');
  });
  it('ひらがな⇔カタカナ', () => {
    expect(hiraganaToKatakana('やまだ たろう ゔ')).toBe('ヤマダ タロウ ヴ');
    expect(katakanaToHiragana('ヤマダ タロウ ー')).toBe('やまだ たろう ー');
  });
  it('半角カナ→全角（濁点・半濁点・小書き・長音）', () => {
    expect(halfKanaToFull('ﾔﾏﾀﾞ ﾀﾛｳ')).toBe('ヤマダ タロウ');
    expect(halfKanaToFull('ｶﾞｷﾞｸﾞｹﾞｺﾞ ﾊﾟﾋﾟﾌﾟﾍﾟﾎﾟ ｳﾞ')).toBe('ガギグゲゴ パピプペポ ヴ');
    expect(halfKanaToFull('ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜｦﾝｧｨｩｪｫｬｭｮｯｰ')).toBe('アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンァィゥェォャュョッー');
    expect(halfKanaToFull('ﾞ単独 ｱﾟ')).toBe('ﾞ単独 アﾟ'); // 結合できない濁点はそのまま
    expect(halfKanaToFull('abc漢字')).toBe('abc漢字');
  });
  it('検索用の正規化で表記ゆれが一致する', () => {
    expect(normalizeForSearch('ﾔﾏﾀﾞ　たろう')).toBe(normalizeForSearch('やまだタロウ'));
    expect(normalizeForSearch('ＡＢＣ')).toBe(normalizeForSearch('abc'));
  });
  it('フリガナ検証', () => {
    expect(isKatakana('ヤマダ タロウ')).toBe(true);
    expect(isKatakana('ヤマダtarou')).toBe(false);
    expect(isKatakana('やまだ')).toBe(false);
    expect(isKatakana('')).toBe(false);
  });
});

describe('normalizeCompanyName（会社名の名寄せキー）', () => {
  it.each([['(株)第一銀行', '株式会社第一銀行'], ['㈱第一銀行', '第一銀行'], ['第一銀行株式会社', '株式会社 第一銀行'], ['株式会社　ＡＢＣ・商事', 'abc商事'], ['ｱｲｳ商事（有）', 'アイウ商事'], ['あいう商事', 'アイウ商事'], ['医療法人 さくら会', 'サクラ会']])('%s と %s は同じキー', (a, b) => { expect(normalizeCompanyName(a)).toBe(normalizeCompanyName(b)); });
  it('別の会社は別のキー。法人格だけの文字列は空', () => {
    expect(normalizeCompanyName('第一銀行')).not.toBe(normalizeCompanyName('第二銀行'));
    expect(normalizeCompanyName('株式会社')).toBe('');
  });
});

describe('normalizePayerName（銀行の振込人名義）', () => {
  it('法人格の略記・半角カナ・小書き文字の違いを吸収して同じキーになる', () => {
    const key = normalizePayerName('ヤマダショウテン');
    for (const bank of ['ｶ)ﾔﾏﾀﾞｼﾖｳﾃﾝ', 'ﾔﾏﾀﾞｼﾖｳﾃﾝ(ｶ', 'ﾕ)ﾔﾏﾀﾞｼﾖｳﾃﾝ', 'ヤマダ　ショウテン', 'やまだしょうてん', 'ﾔﾏﾀﾞ ｼﾖｳﾃﾝ', 'ｶ)ヤマダシヨウテン']) expect(normalizePayerName(bank), bank).toBe(key);
  });
  it('長音・濁点・別の名前は区別する', () => {
    expect(normalizePayerName('ﾋﾞｰﾙｺｳﾎﾞｳ')).toBe(normalizePayerName('ビールコウボウ'));
    expect(normalizePayerName('ビールコウボウ')).not.toBe(normalizePayerName('ヒルコウボウ'));
    expect(normalizePayerName('ﾔﾏﾀﾞ')).not.toBe(normalizePayerName('ヤマタ'));
    expect(normalizePayerName('ｶ)ﾔﾏﾀﾞ')).not.toBe(normalizePayerName('ﾔﾏﾀﾞｶ'));
    expect(normalizePayerName('')).toBe('');
  });
  it('foldSmallKana', () => {
    expect(foldSmallKana('ショウテン ッ ァィゥェォ ヶ')).toBe('シヨウテン ツ アイウエオ ケ');
    expect(foldSmallKana('abc あいう')).toBe('abc あいう');
  });
});
