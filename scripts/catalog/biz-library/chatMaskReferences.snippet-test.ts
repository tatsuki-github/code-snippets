import { describe, expect, it } from 'vitest';
import { prepareChatMask, validateChatMaskReferences } from './chatMaskReferences';

describe('prepareChatMask（モデルへ渡す前に個人情報を差し替える）', () => {
  it('メール・電話・カードを、名前空間つきの置き換え記号にして、発行した記号の一覧を返す', () => {
    const r = prepareChatMask('連絡は taro@example.com か 090-1234-5678。カード 4111 1111 1111 1111', 'FixtureA1');
    expect(r.text).toBe('連絡は [FixtureA1:EMAIL_1] か [FixtureA1:PHONE_1]。カード [FixtureA1:CARD_1]');
    expect([...r.issued].sort()).toEqual(['[FixtureA1:CARD_1]', '[FixtureA1:EMAIL_1]', '[FixtureA1:PHONE_1]']);
    expect(r.text).not.toContain('taro@example.com');
  });
  it('個人情報がなければそのまま・記号なし', () => {
    expect(prepareChatMask('こんにちは', 'FixtureA1')).toEqual({ text: 'こんにちは', issued: [] });
  });
  it('同じ値は同じ記号になる（2 回出てくるメールは EMAIL_1 のまま）', () => {
    const r = prepareChatMask('a@example.com と a@example.com', 'NS12345678');
    expect(r.text).toBe('[NS12345678:EMAIL_1] と [NS12345678:EMAIL_1]');
    expect(r.issued).toEqual(['[NS12345678:EMAIL_1]']);
  });
  it('長すぎる文字列・文字列でない入力は TypeError', () => {
    expect(() => prepareChatMask('x'.repeat(20_001), 'FixtureA1')).toThrow(TypeError);
    expect(() => prepareChatMask(123 as unknown as string, 'FixtureA1')).toThrow(TypeError);
  });
});

describe('validateChatMaskReferences（モデルの出力に、発行していない記号が混ざっていないか）', () => {
  const issued = ['[FixtureA1:EMAIL_1]', '[FixtureA1:PHONE_1]'];
  it('発行済みの記号だけなら、出力をそのまま返す。記号がなくても通す', () => {
    expect(validateChatMaskReferences('お送り先は [FixtureA1:EMAIL_1] です', issued)).toBe('お送り先は [FixtureA1:EMAIL_1] です');
    expect(validateChatMaskReferences('記号なし', [])).toBe('記号なし');
  });
  it('発行していない記号（別の番号・別の名前空間・別の種類）が出力にあれば TypeError（モデルが作り出した参照を戻さない）', () => {
    expect(() => validateChatMaskReferences('[FixtureA1:EMAIL_2]', issued)).toThrow(TypeError);
    expect(() => validateChatMaskReferences('[Other0001:EMAIL_1]', issued)).toThrow(TypeError);
    expect(() => validateChatMaskReferences('[FixtureA1:CARD_1]', issued)).toThrow(TypeError);
    expect(() => validateChatMaskReferences('[FixtureA1:EMAIL_1] と [FixtureA1:MYNUMBER_1]', issued)).toThrow(TypeError);
  });
  it('記号の形でないもの（角括弧つきの普通の文字）は無視する。長すぎる・文字列でない出力は TypeError', () => {
    expect(validateChatMaskReferences('[注] 参考 [1] と [EMAIL_1]', issued)).toContain('[注]');
    expect(() => validateChatMaskReferences('x'.repeat(20_001), issued)).toThrow(TypeError);
    expect(() => validateChatMaskReferences(null as unknown as string, issued)).toThrow(TypeError);
  });
  it('往復: 差し替えた入力から作った記号は、そのまま出力に使える', () => {
    const m = prepareChatMask('a@example.com に送って', 'RoundTrip1');
    expect(() => validateChatMaskReferences(`承知しました。${m.issued[0]} へ送ります。`, m.issued)).not.toThrow();
  });
});
