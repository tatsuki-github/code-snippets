import { describe, expect, it } from 'vitest';
import { prepareAssistantDigest } from './assistantDigestCheckpoint';

const e = (seq: number, id: string, topic = 't-' + id) => ({ seq, id, topic });

describe('assistantDigestCheckpoint', () => {
  it('after の次から through までが欠けず揃っていれば、重複を除いた項目・配信 ID・次のチェックポイントを返す', () => {
    expect(prepareAssistantDigest('daily', 0, 3, [e(1, 'a'), e(2, 'b'), e(3, 'c')])).toEqual({
      delivery: '["daily",0,3]', checkpoint: 3, items: [{ id: 'a', topic: 't-a' }, { id: 'b', topic: 't-b' }, { id: 'c', topic: 't-c' }],
    });
  });
  it('範囲の外（すでに配信済み・まだ先）の項目は無視する。順不同でも連番順に並べる', () => {
    const r = prepareAssistantDigest('d', 2, 4, [e(5, 'z'), e(4, 'y'), e(3, 'x'), e(1, 'old')]);
    expect(r.items.map((i) => i.id)).toEqual(['x', 'y']);
  });
  it('同じ ID が複数の連番にあれば 1 件にまとめる（並びは最初に現れた位置、話題は最後のもの）', () => {
    const r = prepareAssistantDigest('d', 0, 3, [e(1, 'a', 'old'), e(2, 'b'), e(3, 'a', 'new')]);
    expect(r.items).toEqual([{ id: 'a', topic: 'new' }, { id: 'b', topic: 't-b' }]);
  });
  it('同じ連番の重複は同じ内容なら 1 つ、内容が違えば拒否する', () => {
    expect(prepareAssistantDigest('d', 0, 1, [e(1, 'a'), e(1, 'a')]).items).toHaveLength(1);
    expect(() => prepareAssistantDigest('d', 0, 1, [e(1, 'a'), e(1, 'b')])).toThrow('Conflicting');
  });
  it('連番に抜けがあれば拒否する（抜けたまま配信してチェックポイントを進めない）', () => {
    expect(() => prepareAssistantDigest('d', 0, 3, [e(1, 'a'), e(3, 'c')])).toThrow('Incomplete digest window');
  });
  it('不正なチェックポイント・項目は拒否する', () => {
    expect(() => prepareAssistantDigest('d', 3, 3, [])).toThrow(RangeError);
    expect(() => prepareAssistantDigest('', 0, 1, [e(1, 'a')])).toThrow(RangeError);
    expect(() => prepareAssistantDigest('d', 0, 1, [e(0, 'a')])).toThrow('Invalid digest entry');
    expect(() => prepareAssistantDigest('d', 0, 1, [{ seq: 1, id: '', topic: 't' }])).toThrow('Invalid digest entry');
  });
});
