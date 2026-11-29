import { describe, expect, it } from 'vitest';
import { rasterWorldFileFootprint } from './worldFileFootprint';

// ワールドファイルの行順: A（x 方向の画素幅）, D, B, E（y 方向の画素高さ・北が上なら負）, C, F（左上画素の中心）
const north = '1\n0\n0\n-1\n100\n200\n';

describe('worldFileFootprint', () => {
  it('北が上の画像の四隅と範囲を求める（座標は画素の中心なので 0.5 画素外側）', () => {
    const r = rasterWorldFileFootprint(north, 10, 5);
    expect(r.bounds).toEqual({ minX: 99.5, minY: 195.5, maxX: 109.5, maxY: 200.5 });
    expect(r.corners[0]).toEqual({ x: 99.5, y: 200.5 });
    expect(r.corners).toHaveLength(4);
  });
  it('画素の大きさに応じて範囲が伸びる', () => {
    const r = rasterWorldFileFootprint('10\n0\n0\n-10\n0\n0', 2, 2);
    expect(r.bounds).toEqual({ minX: -5, maxX: 15, minY: -15, maxY: 5 });
  });
  it('回転（D・B が 0 でない）でも四隅から範囲を求める', () => {
    const r = rasterWorldFileFootprint('0\n1\n1\n0\n0\n0', 3, 3); // x と y の入れ替え
    expect(r.bounds).toEqual({ minX: -0.5, maxX: 2.5, minY: -0.5, maxY: 2.5 });
  });
  it('行数違い・数値でない行・特異な行列・画像の大きさの誤りは拒否する', () => {
    expect(() => rasterWorldFileFootprint('1\n0\n0\n-1\n100', 1, 1)).toThrow(SyntaxError);
    expect(() => rasterWorldFileFootprint('1\n0\n0\n-1\n100\nabc', 1, 1)).toThrow(SyntaxError);
    expect(() => rasterWorldFileFootprint('0\n0\n0\n0\n1\n1', 1, 1)).toThrow(SyntaxError);
    expect(() => rasterWorldFileFootprint(north, 0, 5)).toThrow(RangeError);
  });
});
