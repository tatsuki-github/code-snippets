import { describe, expect, it } from 'vitest';
import { distanceToGeometryMeters, areaSquareMeters, bboxAround, bboxContainsPoint, bboxIntersects, bboxOf, centroid, geometryContainsPoint, lengthMeters, pointInPolygon, roundCoordinates, validateFeatureCollection, validateGeometry, type Geometry, type Position } from '../scripts/catalog/biz-library/geoJson';
import { distanceMeters } from '../scripts/catalog/biz-library/geo';

const square = (x: number, y: number, s: number): Position[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const poly = (...rings: Position[][]): Geometry => ({ type: 'Polygon', coordinates: rings });

describe('geoJson: 検証', () => {
  it('正常な図形', () => {
    for (const g of [
      { type: 'Point', coordinates: [130.7, 32.8] }, { type: 'Point', coordinates: [130.7, 32.8, 12.5] },
      { type: 'LineString', coordinates: [[0, 0], [1, 1]] }, { type: 'MultiPoint', coordinates: [[0, 0], [1, 1]] },
      poly(square(0, 0, 1)), { type: 'MultiPolygon', coordinates: [[square(0, 0, 1)], [square(5, 5, 1)]] },
      { type: 'MultiLineString', coordinates: [[[0, 0], [1, 1]], [[2, 2], [3, 3]]] },
    ]) expect(validateGeometry(g), JSON.stringify(g)).toEqual([]);
  });
  it('座標の誤り: 範囲外・緯度経度の取り違え・数値以外・次元', () => {
    expect(validateGeometry({ type: 'Point', coordinates: [32.8, 130.7] })[0]).toContain('緯度が範囲外');
    expect(validateGeometry({ type: 'Point', coordinates: [181, 0] })[0]).toContain('経度が範囲外');
    for (const c of [[1], [1, 2, 3, 4], ['1', '2'], [NaN, 0], [Infinity, 0], [null, 0], 'x', null]) expect(validateGeometry({ type: 'Point', coordinates: c }), JSON.stringify(c)).not.toEqual([]);
  });
  it('線・リングの誤り: 点が足りない・閉じていない・空', () => {
    expect(validateGeometry({ type: 'LineString', coordinates: [[0, 0]] })[0]).toContain('2 点以上');
    expect(validateGeometry(poly([[0, 0], [1, 0], [1, 1], [0, 1]]))[0]).toContain('閉じていません');
    expect(validateGeometry(poly([[0, 0], [1, 0], [0, 0]]))[0]).toContain('4 点以上');
    expect(validateGeometry(poly())[0]).toContain('リングが必要');
    expect(validateGeometry({ type: 'MultiPolygon', coordinates: [[]] })[0]).toContain('リングが必要');
    expect(validateGeometry({ type: 'LineString' })).not.toEqual([]);
  });
  it('未対応の type・オブジェクトでないもの・prototype 汚染風の入力', () => {
    expect(validateGeometry({ type: 'GeometryCollection', geometries: [] })[0]).toContain('未対応');
    expect(validateGeometry({ type: 'x'.repeat(500), coordinates: [] })[0].length).toBeLessThan(120); // 長い値をそのままエラーに載せない
    for (const g of [null, undefined, 1, 'Point', [], { coordinates: [0, 0] }, JSON.parse('{"type":"Point","coordinates":[0,0],"__proto__":{"x":1}}')]) validateGeometry(g);
    expect(validateGeometry(JSON.parse('{"__proto__":{"type":"Point"},"coordinates":[0,0]}'))).not.toEqual([]);
  });
  it('頂点数の上限(巨大入力の拒否)', () => {
    const big = { type: 'LineString', coordinates: Array.from({ length: 20_000 }, (_, i) => [i / 1000, 0]) };
    expect(validateGeometry(big)[0]).toContain('上限');
    expect(validateGeometry(big, { maxVertices: 30_000 })).toEqual([]);
    const fc = { type: 'FeatureCollection', features: Array.from({ length: 5 }, () => ({ type: 'Feature', properties: null, geometry: big })) };
    expect(validateFeatureCollection(fc, { maxVertices: 30_000 }).join()).toContain('上限'); // 全体で数える
  });
  it('FeatureCollection: 件数上限・Feature でない要素・properties の型・エラー件数の頭打ち', () => {
    const f = { type: 'Feature', properties: { a: 1 }, geometry: { type: 'Point', coordinates: [0, 0] } };
    expect(validateFeatureCollection({ type: 'FeatureCollection', features: [f, f] })).toEqual([]);
    expect(validateFeatureCollection({ type: 'FeatureCollection', features: Array(11).fill(f) }, { maxFeatures: 10 })[0]).toContain('上限');
    expect(validateFeatureCollection({ type: 'FeatureCollection', features: [{ type: 'Nope' }] })[0]).toContain('Feature ではありません');
    expect(validateFeatureCollection({ type: 'FeatureCollection', features: [{ ...f, properties: [] }] })[0]).toContain('properties');
    expect(validateFeatureCollection({ type: 'FeatureCollection', features: Array(100).fill({ type: 'Feature', properties: null, geometry: { type: 'Point', coordinates: [999, 0] } }) }).length).toBeLessThanOrEqual(20);
    expect(validateFeatureCollection({ type: 'Feature' })[0]).toContain('FeatureCollection');
    expect(validateFeatureCollection(null)).not.toEqual([]);
  });
});

describe('geoJson: 範囲と包含', () => {
  it('bbox', () => {
    expect(bboxOf(poly(square(1, 2, 3)))).toEqual([1, 2, 4, 5]);
    expect(bboxOf({ type: 'MultiPolygon', coordinates: [[square(0, 0, 1)], [square(5, 5, 1)]] })).toEqual([0, 0, 6, 6]);
    expect(bboxOf({ type: 'Point', coordinates: [3, 4] })).toEqual([3, 4, 3, 4]);
    expect(bboxIntersects([0, 0, 1, 1], [1, 1, 2, 2])).toBe(true); // 接するだけも交差
    expect(bboxIntersects([0, 0, 1, 1], [1.1, 0, 2, 1])).toBe(false);
    expect(bboxContainsPoint([0, 0, 1, 1], [1, 1])).toBe(true);
    expect(bboxContainsPoint([0, 0, 1, 1], [1.0001, 1])).toBe(false);
  });
  it('点とポリゴン: 内側・外側・境界・頂点・穴・凹型', () => {
    const outer = square(0, 0, 10), hole = square(4, 4, 2);
    expect(pointInPolygon([5, 1], [outer, hole])).toBe(true);
    expect(pointInPolygon([5, 5], [outer, hole])).toBe(false); // 穴の中
    expect(pointInPolygon([4, 5], [outer, hole])).toBe(true); // 穴の境界は図形に含む
    expect(pointInPolygon([0, 5], [outer])).toBe(true); // 外周の境界
    expect(pointInPolygon([0, 0], [outer])).toBe(true); // 頂点
    expect(pointInPolygon([10.0001, 5], [outer])).toBe(false);
    expect(pointInPolygon([5, 5], [])).toBe(false);
    const L: Position[] = [[0, 0], [10, 0], [10, 3], [3, 3], [3, 10], [0, 10], [0, 0]]; // L 字(凹型)
    expect(pointInPolygon([1, 8], [L])).toBe(true);
    expect(pointInPolygon([8, 8], [L])).toBe(false);
    expect(geometryContainsPoint({ type: 'MultiPolygon', coordinates: [[square(0, 0, 1)], [square(5, 5, 1)]] }, [5.5, 5.5])).toBe(true);
    expect(geometryContainsPoint({ type: 'Point', coordinates: [0, 0] }, [0, 0])).toBe(false);
  });
  it('bboxAround は半径内のすべての点を含む(取りこぼしがない)', () => {
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (const lat of [0, 32.8, 60, 80]) {
      const c = { lat, lng: 130 };
      const box = bboxAround(c, 5000);
      for (let i = 0; i < 400; i++) {
        const p = { lat: lat + (rnd() - 0.5) * 0.2, lng: 130 + (rnd() - 0.5) * 0.6 };
        if (distanceMeters(c, p) <= 5000) expect(bboxContainsPoint(box, [p.lng, p.lat]), `${lat}: ${JSON.stringify(p)}`).toBe(true);
      }
    }
  });
});

describe('geoJson: 長さ・面積・重心', () => {
  it('長さ', () => {
    expect(lengthMeters({ type: 'LineString', coordinates: [[0, 0], [0, 0.1]] })).toBeCloseTo(11119.5, -1);
    expect(lengthMeters({ type: 'MultiLineString', coordinates: [[[0, 0], [0, 0.1]], [[0, 0], [0.1, 0]]] })).toBeCloseTo(22239, -1);
    expect(lengthMeters({ type: 'Point', coordinates: [0, 0] })).toBe(0);
    expect(lengthMeters({ type: 'LineString', coordinates: [[0, 0], [0, 0]] })).toBe(0);
  });
  it('面積: 赤道付近の 1 度四方、緯度による縮み、穴あき、複数', () => {
    expect(areaSquareMeters(poly(square(0, 0, 1)))).toBeGreaterThan(1.23e10);
    expect(areaSquareMeters(poly(square(0, 0, 1)))).toBeLessThan(1.24e10);
    const eq = areaSquareMeters(poly(square(0, 0, 0.1))), at60 = areaSquareMeters(poly(square(0, 60, 0.1)));
    expect(at60 / eq).toBeCloseTo(0.5, 1);
    expect(areaSquareMeters(poly(square(0, 0, 1), square(0.25, 0.25, 0.5)))).toBeCloseTo(areaSquareMeters(poly(square(0, 0, 1))) * 0.75, -6);
    expect(areaSquareMeters({ type: 'MultiPolygon', coordinates: [[square(0, 0, 0.1)], [square(1, 1, 0.1)]] })).toBeGreaterThan(eq * 1.9);
    expect(areaSquareMeters({ type: 'Point', coordinates: [0, 0] })).toBe(0);
    const cw = [...square(0, 0, 1)].reverse();
    expect(areaSquareMeters(poly(cw))).toBeCloseTo(areaSquareMeters(poly(square(0, 0, 1))), 0); // 巻き方向に依らず正
  });
  it('重心と座標の丸め', () => {
    expect(centroid({ type: 'Point', coordinates: [1, 2] })).toEqual({ lng: 1, lat: 2 });
    expect(centroid(poly(square(0, 0, 2)))).toEqual({ lng: 1, lat: 1 });
    expect(roundCoordinates({ type: 'Point', coordinates: [130.123456789, 32.987654321, 10.123456] }, 6).coordinates).toEqual([130.123457, 32.987654, 10.123456]);
    expect((roundCoordinates(poly(square(0.1234567, 0, 1)), 3) as Extract<Geometry, { type: 'Polygon' }>).coordinates[0]![0]).toEqual([0.123, 0]);
  });
});

describe('geoJson: 図形までの距離', () => {
  const origin = { lng: 0, lat: 0 };
  it('点・複数点・線', () => {
    expect(distanceToGeometryMeters({ type: 'Point', coordinates: [0, 0.01] }, origin)).toBeCloseTo(1111.95, 0);
    expect(distanceToGeometryMeters({ type: 'MultiPoint', coordinates: [[1, 1], [0, 0.01]] }, origin)).toBeCloseTo(1111.95, 0);
    // 線分の途中が最短(頂点ではなく辺への垂線)
    expect(distanceToGeometryMeters({ type: 'LineString', coordinates: [[-0.1, 0.01], [0.1, 0.01]] }, origin)).toBeCloseTo(1111.95, 0);
    // 線分の端が最短
    expect(distanceToGeometryMeters({ type: 'LineString', coordinates: [[0.01, 0], [0.1, 0]] }, origin)).toBeCloseTo(1111.95, 0);
    expect(distanceToGeometryMeters({ type: 'LineString', coordinates: [[0.01, 0.01], [0.01, 0.01]] }, origin)).toBeGreaterThan(1500); // 長さ 0 の線
    expect(distanceToGeometryMeters({ type: 'MultiLineString', coordinates: [[[1, 1], [2, 2]], [[0, 0.02], [0.1, 0.02]]] }, origin)).toBeCloseTo(2223.9, 0);
  });
  it('面: 内側・境界は 0、外側は辺までの距離、穴の中は穴の縁まで', () => {
    const sq = poly(square(-0.01, -0.01, 0.02));
    expect(distanceToGeometryMeters(sq, origin)).toBe(0);
    expect(distanceToGeometryMeters(sq, { lng: 0.01, lat: 0 })).toBe(0); // 境界上
    expect(distanceToGeometryMeters(sq, { lng: 0.02, lat: 0 })).toBeCloseTo(1111.95, 0);
    expect(distanceToGeometryMeters(sq, { lng: 0.02, lat: 0.02 })).toBeCloseTo(Math.hypot(1111.95, 1111.95), 0); // 角が最短
    const donut = poly(square(-0.1, -0.1, 0.2), square(-0.02, -0.02, 0.04));
    expect(distanceToGeometryMeters(donut, origin)).toBeCloseTo(2223.9, 0); // 穴の縁まで
    expect(distanceToGeometryMeters({ type: 'MultiPolygon', coordinates: [[square(5, 5, 1)], [square(-0.01, -0.01, 0.02)]] }, { lng: 0.02, lat: 0 })).toBeCloseTo(1111.95, 0);
  });
  it('緯度が高いと経度方向の距離が縮む(局所補正)', () => {
    const d = distanceToGeometryMeters({ type: 'LineString', coordinates: [[0.1, 59], [0.1, 61]] }, { lng: 0, lat: 60 });
    expect(d).toBeGreaterThan(5400);
    expect(d).toBeLessThan(5700); // 0.1 度 × 111km × cos(60°) ≒ 5.56km
  });
});
