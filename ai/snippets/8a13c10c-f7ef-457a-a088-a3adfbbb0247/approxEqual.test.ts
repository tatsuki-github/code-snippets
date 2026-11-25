import { describe, expect, it } from 'vitest';
import { ApproxError, assertApprox, diffApprox } from './approxEqual';

describe('approxEqual', () => {
  it('浮動小数の誤差は等しいとみなす。NaN 同士・-0 と 0 も等しい', () => {
    expect(diffApprox({ a: 0.3, b: NaN, c: 0, d: 1e20 }, { a: 0.1 + 0.2, b: NaN, c: -0, d: 1e20 + 1 })).toEqual([]);
    expect(diffApprox(1, 1.0001)).toEqual([{ path: '$', kind: 'value', expected: 1, actual: 1.0001 }]);
    expect(diffApprox(1, 1.0001, { rel: 1e-3 })).toEqual([]);
    expect(diffApprox(Infinity, Infinity)).toEqual([]);
    expect(diffApprox(Infinity, 1e308)).toHaveLength(1);
  });
  it('パスごとの誤差（[*] は任意の添字）', () => {
    const e = {
      rows: [
        { score: 0.5, n: 10 },
        { score: 0.25, n: 20 },
      ],
    };
    const a = {
      rows: [
        { score: 0.5004, n: 10 },
        { score: 0.2496, n: 20.0004 },
      ],
    };
    const d = diffApprox(e, a, {
      tolerance: { '$.rows[*].score': { abs: 0.001 } },
    });
    expect(d.map((x) => x.path)).toEqual(['$.rows[1].n']);
  });
  it('違いを全部パスつきで返す（型・件数・無い・余分）', () => {
    const d = diffApprox({ a: 1, s: 'x', list: [1, 2, 3], o: { k: true }, u: undefined }, { a: '1', s: 'y', list: [1, 2], o: { k: true, z: 1 }, more: null });
    expect(d).toEqual([
      { path: '$.a', kind: 'type', expected: 1, actual: '1' },
      { path: '$.s', kind: 'value', expected: 'x', actual: 'y' },
      { path: '$.list', kind: 'length', expected: 3, actual: 2 },
      { path: '$.list[2]', kind: 'missing', expected: 3 },
      { path: '$.o.z', kind: 'extra', actual: 1 },
      { path: '$.more', kind: 'extra', actual: null },
    ]);
    expect(diffApprox({ a: 1 }, { a: 1, b: 2 }, { allowExtra: true })).toEqual([]);
  });
  it('ignore はパス・キー名の末尾一致', () => {
    const e = {
      id: 1,
      meta: { requestId: 'a', ok: true },
      rows: [{ id: 5, v: 1 }],
    };
    const a = {
      id: 2,
      meta: { requestId: 'b', ok: true },
      rows: [{ id: 6, v: 1, updatedAt: 'x' }],
    };
    expect(diffApprox(e, a, { ignore: ['id', '$.meta.requestId', '[*].updatedAt'] })).toEqual([]);
    // userId は "id" の末尾一致に入らない（キー名の単位で比べる）
    expect(diffApprox({ userId: 1 }, { userId: 2 }, { ignore: ['id'] })).toHaveLength(1);
    expect(diffApprox({ m: { a: 1, b: 2 } }, { m: { a: 9, b: 9 } }, { ignore: ['$.m.*'] })).toEqual([]);
  });
  it('順不同の配列は要素を対応づけて比べ、違いは期待側の添字で示す', () => {
    const e = {
      rows: [
        { k: 'a', v: 1 },
        { k: 'b', v: 2 },
        { k: 'c', v: 3 },
      ],
    };
    expect(
      diffApprox(
        e,
        {
          rows: [
            { k: 'c', v: 3 },
            { k: 'a', v: 1 },
            { k: 'b', v: 2 },
          ],
        },
        { unordered: ['$.rows'] },
      ),
    ).toEqual([]);
    const d = diffApprox(
      e,
      {
        rows: [
          { k: 'c', v: 3 },
          { k: 'b', v: 20 },
          { k: 'a', v: 1 },
          { k: 'z', v: 9 },
        ],
      },
      { unordered: ['$.rows'] },
    );
    expect(d).toEqual([
      { path: '$.rows[1].v', kind: 'value', expected: 2, actual: 20 },
      { path: '$.rows[?]', kind: 'extra', actual: { k: 'z', v: 9 } },
    ]);
    const missing = diffApprox([1, 2, 2], [2, 1], { unordered: ['$'] });
    expect(missing).toEqual([{ path: '$[2]', kind: 'missing', expected: 2 }]);
    // 順序を問わない指定が無ければ順番どおりに比べる
    expect(diffApprox([1, 2], [2, 1])).toHaveLength(2);
  });
  it('Date は時刻で比べる。limit で件数を絞る', () => {
    expect(diffApprox({ d: new Date('2026-01-01T00:00:00Z') }, { d: new Date(Date.UTC(2026, 0, 1)) })).toEqual([]);
    expect(diffApprox(Array(50).fill(0), Array(50).fill(1), { limit: 3 })).toHaveLength(3);
  });
  it('assertApprox は読める説明つきで投げる', () => {
    try {
      assertApprox({ total: 100, items: [1] }, { total: 100.5, items: [] });
      throw new Error('投げるはず');
    } catch (e) {
      expect(e).toBeInstanceOf(ApproxError);
      expect((e as Error).message).toBe('値が一致しません（3 件）\n  $.total: 期待 100 / 実際 100.5（差 0.5）\n  $.items: 件数 期待 1 / 実際 0\n  $.items[0]: 無い（期待 1）');
    }
  });
});
