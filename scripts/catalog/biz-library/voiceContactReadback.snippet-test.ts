import { describe, expect, it } from 'vitest';
import { confirmVoiceContact } from './voiceContactReadback';

const candidate = { session: 's1', turn: 2, phone: '090-1234-5678', issuedAt: 1000 };
const reply = (over = {}) => ({ session: 's1', turn: 2, phone: '09012345678', now: 2000, ...over });

describe('voiceContactReadback', () => {
  it('読み上げた番号に「はい」と返された番号が一致すれば確認済み（下 4 桁だけ返す）。全角・ハイフン・空白の違いは無視', () => {
    expect(confirmVoiceContact(candidate, reply())).toEqual({ kind: 'confirmed', last4: '5678' });
    expect(confirmVoiceContact(candidate, reply({ phone: '０９０ １２３４ ５６７８' })).kind).toBe('confirmed');
  });
  it('番号が違えば mismatch', () => {
    expect(confirmVoiceContact(candidate, reply({ phone: '09012345679' }))).toEqual({ kind: 'mismatch' });
  });
  it('別の通話・別のターン・時間切れ（120 秒以上）・時刻の逆転は stale（古い確認を使わない）', () => {
    expect(confirmVoiceContact(candidate, reply({ session: 's2' })).kind).toBe('stale');
    expect(confirmVoiceContact(candidate, reply({ turn: 1 })).kind).toBe('stale');
    expect(confirmVoiceContact(candidate, reply({ now: 1000 + 119_999 })).kind).toBe('confirmed');
    expect(confirmVoiceContact(candidate, reply({ now: 1000 + 120_000 })).kind).toBe('stale');
    expect(confirmVoiceContact(candidate, reply({ now: 999 })).kind).toBe('stale');
  });
  it('番号として読めない入力（文字・短すぎる・長すぎる）は拒否する', () => {
    expect(() => confirmVoiceContact(candidate, reply({ phone: 'abc-defg' }))).toThrow('Invalid callback number');
    expect(() => confirmVoiceContact(candidate, reply({ phone: '123456' }))).toThrow(TypeError);
    expect(() => confirmVoiceContact({ ...candidate, phone: 'x' }, reply())).toThrow(TypeError);
  });
  it('確認の記録そのものが不正なら拒否する', () => {
    expect(() => confirmVoiceContact({ ...candidate, session: '' }, reply({ session: '' }))).toThrow('Invalid callback confirmation');
    expect(() => confirmVoiceContact({ ...candidate, turn: 0 }, reply({ turn: 0 }))).toThrow(TypeError);
    expect(() => confirmVoiceContact({ ...candidate, issuedAt: -1 }, reply())).toThrow(TypeError);
  });
});
