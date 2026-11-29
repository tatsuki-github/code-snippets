import { describe, expect, it } from 'vitest';
import { convertCocoBoxes } from './cocoYoloBoxes';

const size = { width: 100, height: 100 };

describe('cocoYoloBoxes', () => {
  it('COCO の [x, y, w, h]（左上基準・画素）を、YOLO の中心座標・正規化へ変換し、カテゴリ ID を連番に直す', () => {
    const r = convertCocoBoxes(size, [1, 5], [{ category_id: 5, bbox: [10, 20, 30, 40] }]);
    expect(r).toHaveLength(1);
    expect(r[0]!.classIndex).toBe(1);
    expect(r[0]!.x).toBeCloseTo(0.25);
    expect(r[0]!.y).toBeCloseTo(0.4);
    expect(r[0]!.width).toBeCloseTo(0.3);
    expect(r[0]!.height).toBeCloseTo(0.4);
  });
  it('画像からはみ出した部分は切り詰め、完全に外なら捨てる', () => {
    const r = convertCocoBoxes(size, [1], [{ category_id: 1, bbox: [90, 90, 30, 30] }, { category_id: 1, bbox: [200, 200, 10, 10] }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ x: 0.95, y: 0.95 });
    expect(r[0]!.width).toBeCloseTo(0.1);
  });
  it('iscrowd=1 の群衆領域は除く', () => {
    expect(convertCocoBoxes(size, [1], [{ category_id: 1, bbox: [0, 0, 10, 10], iscrowd: 1 }])).toEqual([]);
  });
  it('未知のカテゴリ・幅や高さが 0 以下・数値でない座標は拒否する', () => {
    expect(() => convertCocoBoxes(size, [1], [{ category_id: 9, bbox: [0, 0, 1, 1] }])).toThrow(TypeError);
    expect(() => convertCocoBoxes(size, [1], [{ category_id: 1, bbox: [0, 0, 0, 1] }])).toThrow(TypeError);
    expect(() => convertCocoBoxes(size, [1], [{ category_id: 1, bbox: [NaN, 0, 1, 1] }])).toThrow(TypeError);
  });
  it('不正な画像サイズ・カテゴリ ID の重複や負数は拒否する', () => {
    expect(() => convertCocoBoxes({ width: 0, height: 10 }, [1], [])).toThrow(RangeError);
    expect(() => convertCocoBoxes(size, [1, 1], [])).toThrow(TypeError);
    expect(() => convertCocoBoxes(size, [-1], [])).toThrow(TypeError);
  });
});
