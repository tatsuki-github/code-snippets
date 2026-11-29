import { describe, expect, it } from 'vitest';
import { orderOcrTextBlocks } from './ocrReadingOrder';

const b = (id: string, x: number, y: number, text = id, page = 1, column = 1) => ({ id, page, column, x, y, text });

describe('orderOcrTextBlocks（OCR のブロックを読む順に並べる）', () => {
  it('同じ行（y の差が許容内）は左から右へつなぐ。行は上から下へ', () => {
    const r = orderOcrTextBlocks([b('c', 200, 52, '価格'), b('a', 10, 50, '品名'), b('b', 100, 48, '数量'), b('d', 10, 100, 'りんご')], 10);
    expect(r).toEqual([
      { page: 1, column: 1, ids: ['a', 'b', 'c'], text: '品名 数量 価格' },
      { page: 1, column: 1, ids: ['d'], text: 'りんご' },
    ]);
  });
  it('許容を超える y の差は別の行。ちょうど許容値は同じ行', () => {
    expect(orderOcrTextBlocks([b('a', 0, 0), b('b', 50, 10)], 10)).toHaveLength(1);
    expect(orderOcrTextBlocks([b('a', 0, 0), b('b', 50, 11)], 10)).toHaveLength(2);
  });
  it('ページ → 段（column）→ 行の順。左の段を読み終えてから右の段', () => {
    const r = orderOcrTextBlocks([b('r1', 300, 10, '右上', 1, 2), b('l2', 10, 200, '左下', 1, 1), b('l1', 10, 10, '左上', 1, 1), b('p2', 10, 10, '次頁', 2, 1)], 5);
    expect(r.map((x) => x.text)).toEqual(['左上', '左下', '右上', '次頁']);
    expect(r.map((x) => [x.page, x.column])).toEqual([[1, 1], [1, 1], [1, 2], [2, 1]]);
  });
  it('段をまたいで同じ行にはしない（同じ y でも段が違えば別）', () => {
    expect(orderOcrTextBlocks([b('a', 10, 10, 'A', 1, 1), b('b', 300, 10, 'B', 1, 2)], 100)).toHaveLength(2);
  });
  it('テキストの前後の空白は取る。入力の並び順に依らず同じ結果。同じ x のときは y・id で決まる', () => {
    const blocks = [b('b', 10, 0, ' B '), b('a', 10, 0, 'A')];
    expect(orderOcrTextBlocks(blocks, 5)[0]!.text).toBe('A B');
    expect(orderOcrTextBlocks([...blocks].reverse(), 5)).toEqual(orderOcrTextBlocks(blocks, 5));
  });
  it('空の入力は空。入力の配列は書き換えない', () => {
    expect(orderOcrTextBlocks([], 5)).toEqual([]);
    const input = [b('b', 20, 0), b('a', 10, 0)];
    orderOcrTextBlocks(input, 5);
    expect(input.map((x) => x.id)).toEqual(['b', 'a']);
  });
  it('不正なブロック（重複 id・ページ 0・負の座標・空のテキスト・NaN）は TypeError。許容値・件数が不正なら RangeError', () => {
    expect(() => orderOcrTextBlocks([b('a', 0, 0), b('a', 1, 1)], 5)).toThrow(TypeError);
    expect(() => orderOcrTextBlocks([b('a', 0, 0, 'x', 0)], 5)).toThrow(TypeError);
    expect(() => orderOcrTextBlocks([b('a', -1, 0)], 5)).toThrow(TypeError);
    expect(() => orderOcrTextBlocks([b('a', 0, 0, '   ')], 5)).toThrow(TypeError);
    expect(() => orderOcrTextBlocks([b('a', Number.NaN, 0)], 5)).toThrow(TypeError);
    expect(() => orderOcrTextBlocks([], -1)).toThrow(RangeError);
    expect(() => orderOcrTextBlocks([], Number.NaN)).toThrow(RangeError);
    expect(() => orderOcrTextBlocks(Array.from({ length: 20_001 }, (_, i) => b(`i${i}`, 0, 0)), 5)).toThrow(RangeError);
  });
});
