import { describe, expect, it } from 'vitest';
import { assembleA2ATextArtifact } from './a2aArtifactAssembly';

const p = (seq: number, text: string, lastChunk = false, artifact = 'a1') => ({ seq, artifact, append: seq > 1, lastChunk, text });

describe('a2aArtifactAssembly', () => {
  it('最後の断片まで届いたら連結した本文を返す', () => {
    expect(assembleA2ATextArtifact('a1', [p(1, 'こん'), p(2, 'にちは', true)])).toEqual({ id: 'a1', complete: true, text: 'こんにちは' });
  });
  it('最後の断片が未着なら、途中の本文は返さない', () => {
    expect(assembleA2ATextArtifact('a1', [p(1, 'abc')])).toEqual({ id: 'a1', complete: false, text: null });
    expect(assembleA2ATextArtifact('a1', [])).toEqual({ id: 'a1', complete: false, text: null });
  });
  it('順序の飛び・重複・別の成果物・append の誤り・完了後の断片は拒否する', () => {
    expect(() => assembleA2ATextArtifact('a1', [p(1, 'a'), p(3, 'c')])).toThrow(TypeError);
    expect(() => assembleA2ATextArtifact('a1', [p(1, 'a'), p(1, 'a')])).toThrow(TypeError);
    expect(() => assembleA2ATextArtifact('a1', [p(1, 'a', false, 'other')])).toThrow(TypeError);
    expect(() => assembleA2ATextArtifact('a1', [{ ...p(1, 'a'), append: true }])).toThrow(TypeError);
    expect(() => assembleA2ATextArtifact('a1', [p(1, 'a', true), p(2, 'b')])).toThrow(TypeError);
  });
  it('文字数の上限を超えたら拒否する', () => {
    expect(() => assembleA2ATextArtifact('a1', [p(1, 'abc'), p(2, 'de', true)], 4)).toThrow(RangeError);
    expect(assembleA2ATextArtifact('a1', [p(1, 'abc'), p(2, 'd', true)], 4).complete).toBe(true);
  });
});
