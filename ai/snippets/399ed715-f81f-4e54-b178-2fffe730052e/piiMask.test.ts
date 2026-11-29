import { describe, expect, it } from 'vitest';
import { isValidMyNumber, maskPii } from './piiMask';

describe('piiMask', () => {
  it('メールをプレースホルダーに置き換え、同じ値は同じプレースホルダーにする', () => {
    const r = maskPii('連絡は taro@example.com へ。cc: taro@example.com と hanako@example.org');
    expect(r.text).toBe('連絡は [EMAIL_1] へ。cc: [EMAIL_1] と [EMAIL_2]');
    expect(r.entries.map((e) => e.original)).toEqual(['taro@example.com', 'hanako@example.org']);
  });
  it('日本の電話番号（携帯・固定・+81）を検出する', () => {
    expect(maskPii('090-1234-5678 / 03-1234-5678 / +81 90 1234 5678').text).toBe('[PHONE_1] / [PHONE_2] / [PHONE_3]');
  });
  it('カードは Luhn の検査に通るものだけ。通らない番号はそのまま', () => {
    expect(maskPii('カード 4111 1111 1111 1111 です').text).toBe('カード [CARD_1] です');
    expect(maskPii('番号 4111111111111112').text).toBe('番号 4111111111111112');
  });
  it('マイナンバーは検査用数字が合うものだけ。通らない 12 桁はそのまま', () => {
    expect(isValidMyNumber('123456789018')).toBe(true);
    expect(isValidMyNumber('123456789019')).toBe(false);
    expect(isValidMyNumber('12345678901')).toBe(false);
    expect(maskPii('個人番号 1234-5678-9018').text).toBe('個人番号 [MYNUMBER_1]');
    expect(maskPii('注文 123456789019').text).toBe('注文 123456789019');
  });
  it('種類を絞れる（指定しなかった種類は残す）', () => {
    expect(maskPii('a@b.com 090-1234-5678', ['EMAIL']).text).toBe('[EMAIL_1] 090-1234-5678');
  });
  it('応答中のプレースホルダーを元の値に戻せる（[EMAIL_1] と [EMAIL_10] を取り違えない）', () => {
    const r = maskPii('宛先 taro@example.com');
    expect(r.restore('[EMAIL_1] 宛に返信しました。[EMAIL_10] は別')).toBe('taro@example.com 宛に返信しました。[EMAIL_10] は別');
  });
  it('全角の数字・記号も NFKC で正規化してから検出する', () => {
    expect(maskPii('０９０－１２３４－５６７８').text).toBe('[PHONE_1]');
  });
  it('名前空間つきのプレースホルダー（利用者の文章に偽のプレースホルダーを仕込まれても混同しない）', () => {
    expect(maskPii('a@b.com', ['EMAIL'], { namespace: 'abcd1234' }).text).toBe('[abcd1234:EMAIL_1]');
    expect(() => maskPii('x', ['EMAIL'], { namespace: 'short' })).toThrow(TypeError);
    expect(() => maskPii('偽の [abcd1234:EMAIL_1]', ['EMAIL'], { namespace: 'abcd1234' })).toThrow(TypeError);
  });
  it('個人情報が無ければ変更せず、長い数字・記号の列でも時間がかからない', () => {
    expect(maskPii('こんにちは')).toMatchObject({ text: 'こんにちは', entries: [] });
    const t0 = Date.now();
    maskPii('a'.repeat(20000) + '@' + '1-'.repeat(5000));
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});
