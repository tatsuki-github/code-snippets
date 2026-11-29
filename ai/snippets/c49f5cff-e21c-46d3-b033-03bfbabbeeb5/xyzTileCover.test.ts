import { describe, expect, it } from 'vitest';
import { coverXyzTiles } from './xyzTileCover';

const world = { west: -180, east: 180, south: -85, north: 85 };

describe('coverXyzTiles（Web メルカトルの XYZ タイル）', () => {
  it('ズーム 0 は世界全体で 1 枚', () => {
    expect(coverXyzTiles(world, 0)).toEqual([{ z: 0, x: 0, y: 0 }]);
  });
  it('1 点の範囲は、その点を含む 1 枚。東京駅（139.7671, 35.6812）のズーム 10 は 909/403', () => {
    expect(coverXyzTiles({ west: 139.7671, east: 139.7671, south: 35.6812, north: 35.6812 }, 10)).toEqual([{ z: 10, x: 909, y: 403 }]);
  });
  it('ズーム 1 は世界で 4 枚。範囲の四隅のタイルを含む', () => {
    const t = coverXyzTiles(world, 1);
    expect(t).toHaveLength(4);
    expect(t.map((x) => `${x.x}/${x.y}`).sort()).toEqual(['0/0', '0/1', '1/0', '1/1']);
    expect(coverXyzTiles({ west: -179, east: -170, south: 80, north: 84 }, 3)).toEqual([{ z: 3, x: 0, y: 0 }]);
    expect(coverXyzTiles({ west: 170, east: 179.99, south: -84, north: -80 }, 3)).toEqual([{ z: 3, x: 7, y: 7 }]);
  });
  it('矩形の範囲は列 × 行の枚数（x が増える順・y が増える順）', () => {
    const t = coverXyzTiles({ west: 139.0, east: 140.0, south: 35.0, north: 36.0 }, 8);
    const xs = new Set(t.map((x) => x.x)), ys = new Set(t.map((x) => x.y));
    expect(t).toHaveLength(xs.size * ys.size);
    expect(t.every((x) => x.z === 8)).toBe(true);
  });
  it('日付変更線をまたぐ範囲（west > east）は、東端と西端の 2 つの範囲に分ける', () => {
    const t = coverXyzTiles({ west: 170, east: -170, south: 0, north: 10 }, 3);
    const xs = [...new Set(t.map((x) => x.x))].sort((a, b) => a - b);
    expect(xs).toEqual([0, 7]); // 170°E は x=7、170°W は x=0
  });
  it('枚数の上限を超えたら RangeError（既定 10,000 枚）', () => {
    expect(() => coverXyzTiles(world, 8)).toThrow(RangeError);
    expect(coverXyzTiles(world, 2, 16)).toHaveLength(16);
    expect(() => coverXyzTiles(world, 2, 15)).toThrow(RangeError);
  });
  it('範囲外の値（ズーム・緯度・経度・南北の逆転・NaN）は RangeError', () => {
    for (const z of [-1, 23, 1.5]) expect(() => coverXyzTiles(world, z)).toThrow(RangeError);
    expect(() => coverXyzTiles({ ...world, north: 86 }, 1)).toThrow(RangeError);
    expect(() => coverXyzTiles({ ...world, west: -181 }, 1)).toThrow(RangeError);
    expect(() => coverXyzTiles({ ...world, south: 10, north: 5 }, 1)).toThrow(RangeError);
    expect(() => coverXyzTiles({ ...world, east: Number.NaN }, 1)).toThrow(RangeError);
    expect(() => coverXyzTiles(world, 1, 0)).toThrow(RangeError);
  });
});
