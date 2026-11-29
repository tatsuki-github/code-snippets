import { describe, expect, it } from 'vitest';
import { measureRagRetrieval } from './ragRetrievalMetrics';

describe('ragRetrievalMetrics', () => {
  it('上位 k 件での再現率と MRR（最初の正解の順位の逆数）を平均する', () => {
    const r = measureRagRetrieval([
      { id: 'q1', relevant: ['a', 'b'], retrieved: ['x', 'a', 'y', 'b'] }, // k=2: 正解 1/2 → recall 0.5、rank 2 → 0.5
      { id: 'q2', relevant: ['c'], retrieved: ['c', 'z'] },                // recall 1、rank 1 → 1
    ], 2);
    expect(r).toEqual({ evaluated: 2, skipped: 0, recall: 0.75, mrr: 0.75 });
  });
  it('k より下位にしか正解が無ければ 0', () => {
    expect(measureRagRetrieval([{ id: 'q', relevant: ['a'], retrieved: ['x', 'y', 'a'] }], 2)).toEqual({ evaluated: 1, skipped: 0, recall: 0, mrr: 0 });
  });
  it('正解の無い質問は集計から外し、skipped に数える', () => {
    const r = measureRagRetrieval([{ id: 'q1', relevant: [], retrieved: ['a'] }, { id: 'q2', relevant: ['a'], retrieved: ['a'] }], 5);
    expect(r).toEqual({ evaluated: 1, skipped: 1, recall: 1, mrr: 1 });
  });
  it('評価できる質問が 1 件も無ければ null（0 と区別する）', () => {
    expect(measureRagRetrieval([], 3)).toEqual({ evaluated: 0, skipped: 0, recall: null, mrr: null });
    expect(measureRagRetrieval([{ id: 'q', relevant: [], retrieved: [] }], 3).recall).toBeNull();
  });
  it('重複した質問 ID・検索結果や正解の重複・不正な k は拒否する', () => {
    expect(() => measureRagRetrieval([{ id: 'q', relevant: ['a'], retrieved: [] }, { id: 'q', relevant: ['a'], retrieved: [] }], 1)).toThrow(TypeError);
    expect(() => measureRagRetrieval([{ id: 'q', relevant: ['a'], retrieved: ['a', 'a'] }], 1)).toThrow(TypeError);
    expect(() => measureRagRetrieval([{ id: 'q', relevant: ['a', 'a'], retrieved: [] }], 1)).toThrow(TypeError);
    expect(() => measureRagRetrieval([], 0)).toThrow(RangeError);
  });
});
