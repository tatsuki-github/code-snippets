import { describe, expect, it } from 'vitest';
import { fuseRagRankings } from './ragRankFusion';

describe('fuseRagRankings（RRF: 複数の検索結果の順位を統合する）', () => {
  it('両方の検索で上位のものが上に来る（スコア = 重み / (k + 順位)、k=60）', () => {
    const r = fuseRagRankings([{ weight: 1, ids: ['a', 'b', 'c'] }, { weight: 1, ids: ['b', 'a', 'd'] }], 10);
    expect(r.map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']); // a と b は同点 → id 順
    expect(r[0]!.score).toBeCloseTo(1 / 61 + 1 / 62, 12);
    expect(r[2]!.score).toBeCloseTo(1 / 63, 12);
  });
  it('片方にしかないものも入る。複数の検索で上位に来るものは、片方だけ 1 位のものより上', () => {
    const r = fuseRagRankings([{ weight: 1, ids: ['x', 'both'] }, { weight: 1, ids: ['y', 'both'] }], 10);
    expect(r[0]!.id).toBe('both'); // 2/62 > 1/61
  });
  it('重みで検索の影響を変えられる（キーワード検索 1、ベクトル検索 3 なら、ベクトルの 1 位が勝つ）', () => {
    const r = fuseRagRankings([{ weight: 1, ids: ['kw'] }, { weight: 3, ids: ['vec'] }], 10);
    expect(r.map((x) => x.id)).toEqual(['vec', 'kw']);
  });
  it('件数を limit で切る。k を小さくすると上位の差が大きくなる', () => {
    expect(fuseRagRankings([{ weight: 1, ids: ['a', 'b', 'c', 'd'] }], 2).map((x) => x.id)).toEqual(['a', 'b']);
    const small = fuseRagRankings([{ weight: 1, ids: ['a', 'b'] }], 5, 1);
    expect(small[0]!.score).toBeCloseTo(1 / 2, 12);
    expect(small[1]!.score).toBeCloseTo(1 / 3, 12);
  });
  it('空の検索結果・結果なしは空。同点は id の辞書順で決定的', () => {
    expect(fuseRagRankings([], 5)).toEqual([]);
    expect(fuseRagRankings([{ weight: 1, ids: [] }], 5)).toEqual([]);
    expect(fuseRagRankings([{ weight: 1, ids: ['b'] }, { weight: 1, ids: ['a'] }], 5).map((x) => x.id)).toEqual(['a', 'b']);
  });
  it('不正な入力（1 つの検索結果の中の重複・重みが 0 以下・空の id・limit・k）はエラー', () => {
    expect(() => fuseRagRankings([{ weight: 1, ids: ['a', 'a'] }], 5)).toThrow(TypeError);
    expect(() => fuseRagRankings([{ weight: 0, ids: ['a'] }], 5)).toThrow(TypeError);
    expect(() => fuseRagRankings([{ weight: -1, ids: ['a'] }], 5)).toThrow(TypeError);
    expect(() => fuseRagRankings([{ weight: Number.NaN, ids: ['a'] }], 5)).toThrow(TypeError);
    expect(() => fuseRagRankings([{ weight: 1, ids: [''] }], 5)).toThrow(TypeError);
    expect(() => fuseRagRankings([], 0)).toThrow(RangeError);
    expect(() => fuseRagRankings([], 5, 0)).toThrow(RangeError);
  });
});
