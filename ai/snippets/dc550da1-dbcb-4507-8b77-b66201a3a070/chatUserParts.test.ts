import { describe, expect, it } from 'vitest';
import { admitUserChatMessage } from './chatUserParts';

const msg = (parts: unknown[], over = {}) => ({ role: 'user', id: 'm_1', parts, ...over });

describe('chatUserParts', () => {
  it('テキスト部分を連結して受け付ける', () => {
    expect(admitUserChatMessage(msg([{ type: 'text', text: 'こん' }, { type: 'text', text: 'にちは' }]))).toEqual({ id: 'm_1', role: 'user', text: 'こんにちは' });
  });
  it('バイト数（UTF-8）で上限を判定する', () => {
    expect(admitUserChatMessage(msg([{ type: 'text', text: 'あ'.repeat(2) }]), 6).text).toBe('ああ');
    expect(() => admitUserChatMessage(msg([{ type: 'text', text: 'あ'.repeat(3) }]), 6)).toThrow(RangeError);
    expect(() => admitUserChatMessage(msg([{ type: 'text', text: 'abcd' }, { type: 'text', text: 'efg' }]), 6)).toThrow(RangeError);
  });
  it('user 以外の役割・画像などテキスト以外の部分・空の本文は拒否する', () => {
    expect(() => admitUserChatMessage(msg([{ type: 'text', text: 'x' }], { role: 'assistant' }))).toThrow(TypeError);
    expect(() => admitUserChatMessage(msg([{ type: 'image', url: 'u' }]))).toThrow(TypeError);
    expect(() => admitUserChatMessage(msg([{ type: 'text', text: '  ' }]))).toThrow('Empty');
    expect(() => admitUserChatMessage(null)).toThrow(TypeError);
  });
  it('不正な ID・部分の数（0 または 17 以上）は拒否する', () => {
    expect(() => admitUserChatMessage(msg([{ type: 'text', text: 'x' }], { id: 'a b' }))).toThrow(TypeError);
    expect(() => admitUserChatMessage(msg([]))).toThrow(TypeError);
    expect(() => admitUserChatMessage(msg(Array(17).fill({ type: 'text', text: 'x' })))).toThrow(TypeError);
  });
});
