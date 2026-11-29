import { describe, expect, it } from 'vitest';
import { ReadState, ReadStateError, badgeText } from './readReceipts';

const msgs = [
  { seq: 1, authorId: 'b' }, { seq: 2, authorId: 'a' }, { seq: 3, authorId: 'b', mentions: ['a'] }, { seq: 4, authorId: 'c' }, { seq: 5, authorId: 'b', deleted: true },
];

describe('readReceipts', () => {
  it('未読: 自分の発言と削除済みは数えず、最初の未読とメンションを返す', () => {
    const r = new ReadState().unread('a', 'r', msgs);
    expect(r).toEqual({ count: 3, mentions: 1, firstUnreadSeq: 1, badge: 'mention' });
  });
  it('既読の位置までは数えない。位置は進むだけ（古い通知で戻らない）', () => {
    const rs = new ReadState();
    expect(rs.markRead('a', 'r', 3)).toBe(3);
    expect(rs.markRead('a', 'r', 1)).toBe(3);
    expect(rs.unread('a', 'r', msgs)).toMatchObject({ count: 1, mentions: 0, firstUnreadSeq: 4, badge: 'count' });
    rs.markRead('a', 'r', 5);
    expect(rs.unread('a', 'r', msgs)).toEqual({ count: 0, mentions: 0, firstUnreadSeq: null, badge: 'none' });
  });
  it('ユーザー・ルームごとに独立', () => {
    const rs = new ReadState();
    rs.markRead('a', 'r1', 4);
    expect(rs.position('a', 'r2')).toBe(0);
    expect(rs.position('b', 'r1')).toBe(0);
  });
  it('ミュート中は件数のバッジを出さないが、メンションは出す', () => {
    const rs = new ReadState();
    rs.mute('a', 'r');
    expect(rs.unread('a', 'r', [{ seq: 1, authorId: 'b' }]).badge).toBe('none');
    expect(rs.unread('a', 'r', [{ seq: 1, authorId: 'b' }]).count).toBe(1); // 件数自体は数える
    expect(rs.unread('a', 'r', [{ seq: 1, authorId: 'b', mentions: ['a'] }]).badge).toBe('mention');
    rs.mute('a', 'r', false);
    expect(rs.isMuted('a', 'r')).toBe(false);
  });
  it('並びが新しい順でも同じ。全ルーム既読', () => {
    const rs = new ReadState();
    expect(rs.unread('a', 'r', [...msgs].reverse())).toEqual(new ReadState().unread('a', 'r', msgs));
    rs.markAllRead('a', { r1: 10, r2: 3 });
    expect([rs.position('a', 'r1'), rs.position('a', 'r2')]).toEqual([10, 3]);
  });
  it('表示用の件数と不正な位置', () => {
    expect([badgeText(0), badgeText(5), badgeText(99), badgeText(100), badgeText(250, 9)]).toEqual(['', '5', '99', '99+', '9+']);
    expect(() => new ReadState().markRead('a', 'r', -1)).toThrow(ReadStateError);
    expect(() => new ReadState().markRead('a', 'r', 1.5)).toThrow(ReadStateError);
  });
});
