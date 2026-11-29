import { describe, expect, it } from 'vitest';
import { isMobilePhone, isValidPhone, normalizePhone, parsePhone, toE164 } from './jpPhone';

describe('jpPhone', () => {
  it('全角・ハイフン・空白・括弧・+81 を取り除いて、国内の 0 始まりに正規化する', () => {
    expect(normalizePhone('０９０－１２３４－５６７８')).toBe('09012345678');
    expect(normalizePhone('+81 90 1234 5678')).toBe('09012345678');
    expect(normalizePhone('(03) 1234-5678')).toBe('0312345678');
  });
  it('種別ごとに判定して整形する（携帯・IP・フリーダイヤル・ナビダイヤル・03/06）', () => {
    expect(parsePhone('09012345678')).toEqual({ digits: '09012345678', kind: 'mobile', formatted: '090-1234-5678' });
    expect(parsePhone('05012345678')).toMatchObject({ kind: 'ip', formatted: '050-1234-5678' });
    expect(parsePhone('0120123456')).toMatchObject({ kind: 'toll_free', formatted: '0120-123-456' });
    expect(parsePhone('0570123456')).toMatchObject({ kind: 'navi_dial', formatted: '0570-123-456' });
    expect(parsePhone('0312345678')).toMatchObject({ kind: 'landline', formatted: '03-1234-5678' });
    expect(parsePhone('0612345678')).toMatchObject({ kind: 'landline', formatted: '06-1234-5678' });
  });
  it('0800 は携帯の 080 ではなく着信課金（フリーダイヤル）として判定する', () => {
    expect(parsePhone('08001234567')).toMatchObject({ kind: 'toll_free', formatted: '0800-123-4567' });
    expect(parsePhone('08012345678')).toMatchObject({ kind: 'mobile' });
  });
  it('市外局番を網羅しない固定電話は、種別だけ landline で整形はしない', () => {
    expect(parsePhone('0123456789')).toEqual({ digits: '0123456789', kind: 'landline', formatted: null });
  });
  it('桁数は合うが種別が決まらない番号は unknown。桁数が合わない・0 始まりでない入力は null', () => {
    expect(parsePhone('01234567890')).toMatchObject({ kind: 'unknown', formatted: null });
    expect(parsePhone('090123456')).toBeNull();
    expect(parsePhone('1234567890')).toBeNull();
    expect(parsePhone('abc')).toBeNull();
  });
  it('入力欄の検証・携帯判定・E.164 変換', () => {
    expect(isValidPhone('090-1234-5678')).toBe(true);
    expect(isValidPhone('01234567890')).toBe(false);
    expect(isValidPhone('090-1234')).toBe(false);
    expect(isMobilePhone('090-1234-5678')).toBe(true);
    expect(isMobilePhone('03-1234-5678')).toBe(false);
    expect(toE164('090-1234-5678')).toBe('+819012345678');
    expect(toE164('+81 3 1234 5678')).toBe('+81312345678');
    expect(toE164('01234567890')).toBeNull();
    expect(toE164('abc')).toBeNull();
  });
});
