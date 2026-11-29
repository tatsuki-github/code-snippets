import { describe, expect, it } from 'vitest';
import { coalesceBotInbound } from './botInboundCoalescing';

const m = (id: string, at: number, text = id) => ({ id, at, text });

describe('coalesceBotInbound（連投メッセージを 1 つにまとめる）', () => {
  it('メッセージが無ければ empty', () => {
    expect(coalesceBotInbound([], 1000, 50)).toEqual({ kind: 'empty' });
  });
  it('最後のメッセージから quietMs 経つまでは waiting（期限つき）、経ったら ready（改行でつないで返す）', () => {
    const msgs = [m('a', 100, 'こんにちは'), m('b', 130, '質問があります')];
    expect(coalesceBotInbound(msgs, 179, 50)).toEqual({ kind: 'waiting', due: 180 });
    expect(coalesceBotInbound(msgs, 180, 50)).toEqual({ kind: 'ready', ids: ['a', 'b'], text: 'こんにちは\n質問があります' });
  });
  it('quietMs 以上の間が空いたら別のまとまり。先のまとまりだけを返す', () => {
    const msgs = [m('a', 100), m('b', 120), m('c', 200)];
    expect(coalesceBotInbound(msgs, 500, 50)).toEqual({ kind: 'ready', ids: ['a', 'b'], text: 'a\nb' });
    expect(coalesceBotInbound([m('a', 100), m('b', 150)], 500, 50)).toEqual({ kind: 'ready', ids: ['a'], text: 'a' }); // 間がちょうど quietMs
  });
  it('入力の並び順に依らず、時刻順（同時刻は id 順）にまとめる。同じ内容の重複配信は 1 件', () => {
    const r = coalesceBotInbound([m('b', 100, 'B'), m('a', 100, 'A'), m('a', 100, 'A')], 500, 50);
    expect(r).toEqual({ kind: 'ready', ids: ['a', 'b'], text: 'A\nB' });
  });
  it('同じ id で内容や時刻が違う・未来のメッセージ（watermark より後）・空や長すぎる本文は TypeError', () => {
    expect(() => coalesceBotInbound([m('a', 100, 'x'), m('a', 100, 'y')], 500, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound([m('a', 100), m('a', 101)], 500, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound([m('a', 600)], 500, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound([m('a', 1, '   ')], 500, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound([m('a', 1, 'x'.repeat(2001))], 500, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound([m('', 1)], 500, 50)).toThrow(TypeError);
  });
  it('設定の範囲外（quietMs・件数・非整数）は TypeError。期限の桁あふれは RangeError', () => {
    expect(() => coalesceBotInbound([], 1, 0)).toThrow(TypeError);
    expect(() => coalesceBotInbound([], 1, 60_001)).toThrow(TypeError);
    expect(() => coalesceBotInbound([], 1.5, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound(Array.from({ length: 101 }, (_, i) => m(`m${i}`, i)), 1000, 50)).toThrow(TypeError);
    expect(() => coalesceBotInbound([m('a', Number.MAX_SAFE_INTEGER)], Number.MAX_SAFE_INTEGER, 50)).toThrow(RangeError);
  });
});
