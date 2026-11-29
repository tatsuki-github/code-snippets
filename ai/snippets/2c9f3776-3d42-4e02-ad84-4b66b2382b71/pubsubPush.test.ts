import { describe, expect, it } from 'vitest';
import { readPubSubPush } from './pubsubPush';

const SUB = 'projects/p/subscriptions/s';
const push = (data?: string, over = {}) => ({ subscription: SUB, message: { messageId: 'm1', ...(data === undefined ? {} : { data }) }, ...over });

describe('pubsubPush', () => {
  it('期待する購読からの push の、メッセージ ID と本文（Base64 を復号したバイト列）を返す', () => {
    const r = readPubSubPush(push(btoa('hello')), SUB)!;
    expect(r.messageId).toBe('m1');
    expect(new TextDecoder().decode(r.bytes)).toBe('hello');
  });
  it('本文なし（属性だけのメッセージ）は空のバイト列', () => {
    expect(readPubSubPush(push(), SUB)!.bytes).toHaveLength(0);
  });
  it('別の購読からの push は null（無視）。購読名が未指定でも通さない', () => {
    expect(readPubSubPush(push(btoa('x'), { subscription: 'projects/p/subscriptions/other' }), SUB)).toBeNull();
    expect(readPubSubPush(push(btoa('x')), '')).toBeNull();
  });
  it('Base64 の形式違い・パディングの欠落・メッセージ ID なしは拒否する', () => {
    expect(() => readPubSubPush(push('a$$$'), SUB)).toThrow(TypeError);
    expect(() => readPubSubPush(push('aGVsbG8'), SUB)).toThrow(TypeError);
    expect(() => readPubSubPush({ subscription: SUB, message: { messageId: '' } }, SUB)).toThrow(TypeError);
    expect(() => readPubSubPush(push('aGVsbG9='), SUB)).toThrow(RangeError); // 余分なビットが 0 でない
  });
  it('復号後のサイズが上限を超えたら拒否する（上限ちょうどは可）', () => {
    expect(readPubSubPush(push(btoa('12345')), SUB, 5)!.bytes).toHaveLength(5);
    expect(() => readPubSubPush(push(btoa('123456')), SUB, 5)).toThrow();
    expect(() => readPubSubPush(push(), SUB, -1)).toThrow(RangeError);
  });
});
