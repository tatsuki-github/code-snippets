import { describe, expect, it } from 'vitest';
import { endsWithUser, normalizeConversation } from './conversation';

describe('conversation', () => {
  it('同じ役割が続いたら結合し、空メッセージを捨てる', () => {
    const r = normalizeConversation([
      { role: 'user', content: ' 質問1 ' }, { role: 'user', content: '質問2' }, { role: 'assistant', content: '   ' }, { role: 'assistant', content: '回答' },
    ]);
    expect(r).toEqual([{ role: 'user', content: '質問1\n\n質問2' }, { role: 'assistant', content: '回答' }]);
  });
  it('先頭が assistant なら user が来るまで取り除く', () => {
    expect(normalizeConversation([{ role: 'assistant', content: '歓迎' }, { role: 'user', content: 'こんにちは' }])).toEqual([{ role: 'user', content: 'こんにちは' }]);
    expect(normalizeConversation([{ role: 'assistant', content: 'a' }])).toEqual([]);
  });
  it('user と assistant が交互になる', () => {
    const r = normalizeConversation([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'assistant', content: 'c' }, { role: 'user', content: 'd' }]);
    expect(r.map((t) => t.role)).toEqual(['user', 'assistant', 'user']);
    expect(r[1]!.content).toBe('b\n\nc');
  });
  it('入力を書き換えない', () => {
    const src = [{ role: 'user' as const, content: 'a' }, { role: 'user' as const, content: 'b' }];
    normalizeConversation(src);
    expect(src[0]!.content).toBe('a');
  });
  it('endsWithUser は末尾が user のときだけ true', () => {
    expect(endsWithUser([])).toBe(false);
    expect(endsWithUser([{ role: 'assistant', content: 'x' }])).toBe(false);
    expect(endsWithUser([{ role: 'user', content: 'x' }])).toBe(true);
  });
});
