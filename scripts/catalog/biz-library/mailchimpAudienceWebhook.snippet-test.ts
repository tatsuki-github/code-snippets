import { describe, expect, it } from 'vitest';
import { parseMailchimpAudienceChange } from './mailchimpAudienceWebhook';

const form = (over: Record<string, string> = {}) => new URLSearchParams({ type: 'subscribe', fired_at: '2026-01-01 00:00:00', 'data[list_id]': 'L1', 'data[email]': 'a@example.com', ...over }).toString();

describe('mailchimpAudienceWebhook', () => {
  it('対象のリストの登録・解除・クリーン化を、メールと発生時刻つきで読む', () => {
    expect(parseMailchimpAudienceChange(form(), 'L1')).toEqual({ listId: 'L1', type: 'subscribe', email: 'a@example.com', firedAt: '2026-01-01 00:00:00' });
    expect(parseMailchimpAudienceChange(form({ type: 'unsubscribe' }), 'L1')!.type).toBe('unsubscribe');
    expect(parseMailchimpAudienceChange(form({ type: 'cleaned' }), 'L1')!.type).toBe('cleaned');
  });
  it('別のリスト・対象外の種別（プロフィール更新など）は null（無視）', () => {
    expect(parseMailchimpAudienceChange(form({ 'data[list_id]': 'OTHER' }), 'L1')).toBeNull();
    expect(parseMailchimpAudienceChange(form({ type: 'profile' }), 'L1')).toBeNull();
    expect(parseMailchimpAudienceChange(form(), '')).toBeNull();
  });
  it('同じ名前のパラメーターが複数あれば拒否する（どれを信じるか曖昧）', () => {
    expect(() => parseMailchimpAudienceChange(form() + '&type=unsubscribe', 'L1')).toThrow('Duplicate');
    expect(() => parseMailchimpAudienceChange(form() + '&data%5Bemail%5D=b%40example.com', 'L1')).toThrow('Duplicate');
  });
  it('メールの形式違い・欠落、発生時刻なしは拒否する', () => {
    expect(() => parseMailchimpAudienceChange(form({ 'data[email]': 'not-an-email' }), 'L1')).toThrow(TypeError);
    expect(() => parseMailchimpAudienceChange(form({ 'data[email]': '' }), 'L1')).toThrow(TypeError);
    expect(() => parseMailchimpAudienceChange(form({ fired_at: '' }), 'L1')).toThrow(TypeError);
  });
});
