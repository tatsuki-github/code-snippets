import { describe, expect, it } from 'vitest';
import { ClusterError, clusterPoints, type Point } from './clusterPoints';

const shops: Point[] = [
  { id: 'a', lat: 35.6812, lng: 139.7671 }, // 東京駅
  { id: 'b', lat: 35.6896, lng: 139.7006 }, // 新宿駅
  { id: 'c', lat: 35.6905, lng: 139.7010 }, // 新宿駅のすぐ近く
  { id: 'd', lat: 34.7025, lng: 135.4959 }, // 大阪駅
];
const groups = (zoom: number, o = {}) => clusterPoints(shops, zoom, o).map((c) => c.members.join('+')).sort();

describe('clusterPoints', () => {
  it('広域のズームでは近いピンが 1 つにまとまり、拡大すると分かれる', () => {
    expect(groups(4)).toEqual(['a+b+c+d']); // 東京と大阪も画面上は 60px 以内
    expect(groups(6)).toEqual(['a+b+c', 'd']);
    expect(groups(14)).toEqual(['a', 'b+c', 'd']);
    expect(groups(17)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('格子の境目をまたぐ近いピンも、同じ丸にまとめる（点どうしの距離で判断する）', () => {
    const pts: Point[] = [{ id: 'l', lat: 0, lng: 0.00001 }, { id: 'r', lat: 0, lng: -0.00001 }]; // 経度 0 度の格子の境目の両側
    for (const z of [8, 12, 16]) expect(clusterPoints(pts, z).length, String(z)).toBe(1);
  });
  it('まとめた位置は、ピンの緯度経度の平均。件数とメンバーを持つ', () => {
    const c = clusterPoints(shops, 14).find((x) => x.members.includes('b'))!;
    expect(c.count).toBe(2);
    expect(c.lat).toBeCloseTo((35.6896 + 35.6905) / 2, 10);
    expect(c.lng).toBeCloseTo((139.7006 + 139.7010) / 2, 10);
    expect(c.id).toBe('cluster:b+1');
  });
  it('最大ズーム以上では、まとめずにすべて別々に返す（ID 順）', () => {
    const r = clusterPoints(shops, 18);
    expect(r.map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(r.every((c) => c.count === 1)).toBe(true);
    expect(clusterPoints(shops, 14, { maxZoom: 14 }).length).toBe(4);
  });
  it('入力の並び順に依らず、同じ結果になる', () => {
    expect(clusterPoints([...shops].reverse(), 10)).toEqual(clusterPoints(shops, 10));
  });
  it('半径を大きくすると、よりまとまる。ピンがなければ空', () => {
    expect(clusterPoints(shops, 12, { radiusPx: 400 }).length).toBeLessThanOrEqual(clusterPoints(shops, 12, { radiusPx: 20 }).length);
    expect(clusterPoints([], 10)).toEqual([]);
  });
  it('件数の合計は、常にピンの数と同じ', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: 'p' + i, lat: 35 + (i % 20) * 0.01, lng: 139 + Math.floor(i / 20) * 0.01 }));
    for (const z of [3, 9, 13, 16]) expect(clusterPoints(many, z).reduce((s, c) => s + c.count, 0), String(z)).toBe(200);
  });
  it('範囲外の緯度経度・ズーム・半径、ID の重複は拒否する', () => {
    expect(() => clusterPoints([{ id: 'x', lat: 91, lng: 0 }], 5)).toThrow(ClusterError);
    expect(() => clusterPoints([{ id: 'x', lat: 0, lng: 181 }], 5)).toThrow(ClusterError);
    expect(() => clusterPoints(shops, -1)).toThrow('ズーム');
    expect(() => clusterPoints(shops, 5, { radiusPx: 0 })).toThrow('radiusPx');
    expect(() => clusterPoints([shops[0]!, shops[0]!], 5)).toThrow('重複');
  });
});
