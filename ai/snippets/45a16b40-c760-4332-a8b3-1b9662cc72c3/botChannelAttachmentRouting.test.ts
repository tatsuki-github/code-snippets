import { describe, expect, it } from 'vitest';
import { routeBotAttachments } from './botChannelAttachmentRouting';

const f = (id: string, mime = 'image/png', bytes = 100, linkAllowed = true) => ({ id, mime, bytes, linkAllowed });
const ch = { types: ['image/png', 'application/pdf'], maxBytes: 1000, maxFiles: 2, scopedLinks: true };

describe('botChannelAttachmentRouting', () => {
  it('チャンネルの条件に収まるものは添付、収まらないものは限定リンクにする', () => {
    const r = routeBotAttachments([f('a'), f('b', 'video/mp4'), f('c', 'image/png', 5000)], ch);
    expect(r).toEqual([{ id: 'a', route: 'attachment' }, { id: 'b', route: 'scoped_link' }, { id: 'c', route: 'scoped_link' }]);
  });
  it('添付の件数上限を超えた分はリンクへ回す', () => {
    expect(routeBotAttachments([f('a'), f('b'), f('c')], ch).map((x) => x.route)).toEqual(['attachment', 'attachment', 'scoped_link']);
  });
  it('リンクが使えない・許可されていないファイルは人の確認に回す', () => {
    expect(routeBotAttachments([f('a', 'video/mp4', 1, false)], ch)).toEqual([{ id: 'a', route: 'manual_review' }]);
    expect(routeBotAttachments([f('a', 'video/mp4')], { ...ch, scopedLinks: false })).toEqual([{ id: 'a', route: 'manual_review' }]);
  });
  it('サイズが上限ちょうどなら添付できる', () => {
    expect(routeBotAttachments([f('a', 'image/png', 1000)], ch)[0]!.route).toBe('attachment');
  });
  it('不正なファイル情報・上限は拒否する', () => {
    expect(() => routeBotAttachments([f('a'), f('a')], ch)).toThrow();
    expect(() => routeBotAttachments([f('a', 'image/png', 0)], ch)).toThrow();
    expect(() => routeBotAttachments([f('')], ch)).toThrow();
    expect(() => routeBotAttachments([], { ...ch, maxBytes: -1 })).toThrow(RangeError);
  });
});
