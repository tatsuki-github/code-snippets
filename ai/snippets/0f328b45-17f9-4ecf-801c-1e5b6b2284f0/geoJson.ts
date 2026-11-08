import { distanceMeters, type LatLng } from './geo';

/** GeoJSON（RFC 7946）の検証と空間計算の基本: 座標・リングの検証（頂点数の上限つき）、範囲(bbox)、点が図形に含まれるか(穴あきポリゴン対応)、線の長さ、面積、重心。座標は [経度, 緯度]。日付変更線をまたぐ図形は未対応。 */
export type Position = [number, number] | [number, number, number];
export type Geometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'MultiPoint'; coordinates: Position[] }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'MultiLineString'; coordinates: Position[][] }
  | { type: 'Polygon'; coordinates: Position[][] }
  | { type: 'MultiPolygon'; coordinates: Position[][][] };
export type Feature<P = Record<string, unknown>> = { type: 'Feature'; id?: string | number; geometry: Geometry; properties: P | null };
export type FeatureCollection<P = Record<string, unknown>> = { type: 'FeatureCollection'; features: Feature<P>[] };
export type BBox = [minLng: number, minLat: number, maxLng: number, maxLat: number];

const TYPES = new Set(['Point', 'MultiPoint', 'LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function checkPosition(p: unknown, path: string, errs: string[]): boolean {
  if (!Array.isArray(p) || (p.length !== 2 && p.length !== 3) || !p.every((n) => typeof n === 'number' && Number.isFinite(n))) return (errs.push(`${path}: 座標は [経度, 緯度] の数値です`), false);
  if (Math.abs(p[0] as number) > 180) errs.push(`${path}: 経度が範囲外です(${p[0]})`);
  if (Math.abs(p[1] as number) > 90) errs.push(`${path}: 緯度が範囲外です(${p[1]}) ※経度と緯度の順序を確認してください`);
  return true;
}
function checkLine(c: unknown, path: string, errs: string[], count: { n: number }, max: number, min = 2): void {
  if (!Array.isArray(c) || c.length < min) return void errs.push(`${path}: ${min} 点以上が必要です`);
  count.n += c.length;
  if (count.n > max) return void errs.push(`頂点数が上限(${max})を超えています`);
  c.forEach((p, i) => checkPosition(p, `${path}[${i}]`, errs));
}
function checkRing(r: unknown, path: string, errs: string[], count: { n: number }, max: number): void {
  checkLine(r, path, errs, count, max, 4);
  if (Array.isArray(r) && r.length >= 4) {
    const a = r[0] as number[], b = r[r.length - 1] as number[];
    if (Array.isArray(a) && Array.isArray(b) && (a[0] !== b[0] || a[1] !== b[1])) errs.push(`${path}: リングが閉じていません(最初と最後の点が違います)`);
  }
}

/** ジオメトリの検証。エラーの一覧(空なら OK)。頂点数が maxVertices(既定 10,000)を超える図形は拒否(巨大入力による処理の占有を防ぐ)。GeometryCollection は未対応。 */
export function validateGeometry(g: unknown, o: { maxVertices?: number } = {}, path = '$.geometry', count = { n: 0 }): string[] {
  const errs: string[] = [];
  const max = o.maxVertices ?? 10_000;
  if (!isObj(g) || typeof g.type !== 'string') return [`${path}: ジオメトリではありません`];
  if (!TYPES.has(g.type)) return [`${path}: 未対応の type です(${String(g.type).slice(0, 30)})`];
  const c = g.coordinates;
  const each = (v: unknown, f: (x: unknown, p: string) => void) => (Array.isArray(v) ? v.forEach((x, i) => f(x, `${path}.coordinates[${i}]`)) : errs.push(`${path}.coordinates: 配列が必要です`));
  switch (g.type) {
    case 'Point': count.n++; checkPosition(c, `${path}.coordinates`, errs); break;
    case 'MultiPoint': each(c, (p, pp) => (count.n++, count.n <= max && checkPosition(p, pp, errs))); break;
    case 'LineString': checkLine(c, `${path}.coordinates`, errs, count, max); break;
    case 'MultiLineString': each(c, (l, p) => checkLine(l, p, errs, count, max)); break;
    case 'Polygon': each(c, (r, p) => checkRing(r, p, errs, count, max)); if (Array.isArray(c) && c.length === 0) errs.push(`${path}.coordinates: リングが必要です`); break;
    case 'MultiPolygon': each(c, (poly, pp) => { if (!Array.isArray(poly) || poly.length === 0) errs.push(`${pp}: リングが必要です`); else poly.forEach((r, i) => checkRing(r, `${pp}[${i}]`, errs, count, max)); }); break;
  }
  if (count.n > max && !errs.some((e) => e.includes('上限'))) errs.push(`頂点数が上限(${max})を超えています`);
  return errs.slice(0, 20);
}

/** FeatureCollection の検証。features の件数と、全体の頂点数に上限を設ける。 */
export function validateFeatureCollection(fc: unknown, o: { maxFeatures?: number; maxVertices?: number } = {}): string[] {
  if (!isObj(fc) || fc.type !== 'FeatureCollection' || !Array.isArray(fc.features)) return ['$: FeatureCollection ではありません'];
  const maxF = o.maxFeatures ?? 5000;
  if (fc.features.length > maxF) return [`features が上限(${maxF}件)を超えています`];
  const errs: string[] = [];
  const count = { n: 0 };
  for (const [i, f] of fc.features.entries()) {
    if (!isObj(f) || f.type !== 'Feature') { errs.push(`$.features[${i}]: Feature ではありません`); continue; }
    if (f.properties !== null && f.properties !== undefined && !isObj(f.properties)) errs.push(`$.features[${i}].properties: オブジェクトか null です`);
    errs.push(...validateGeometry(f.geometry, { maxVertices: o.maxVertices }, `$.features[${i}].geometry`, count));
    if (errs.length >= 20) break;
  }
  return errs.slice(0, 20);
}

const positions = (g: Geometry): Position[] => {
  switch (g.type) {
    case 'Point': return [g.coordinates];
    case 'MultiPoint': case 'LineString': return g.coordinates;
    case 'MultiLineString': case 'Polygon': return g.coordinates.flat();
    case 'MultiPolygon': return g.coordinates.flat(2);
  }
};
/** 図形を囲む最小の矩形 [minLng, minLat, maxLng, maxLat]。検証済みの図形を渡すこと。 */
export function bboxOf(g: Geometry): BBox {
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of positions(g)) (a = Math.min(a, x), b = Math.min(b, y), c = Math.max(c, x), d = Math.max(d, y));
  return [a, b, c, d];
}
export const bboxIntersects = (p: BBox, q: BBox) => p[0] <= q[2] && p[2] >= q[0] && p[1] <= q[3] && p[3] >= q[1];
export const bboxContainsPoint = (b: BBox, [x, y]: Position) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
/** 中心と半径(m)を囲む矩形。緯度が高いほど経度方向が広がる点を補正する。極付近・日付変更線は未対応。 */
export function bboxAround(center: LatLng, meters: number): BBox {
  const dLat = (meters / 6_371_008.8) * (180 / Math.PI);
  const dLng = dLat / Math.max(Math.cos((center.lat * Math.PI) / 180), 1e-6);
  return [center.lng - dLng, center.lat - dLat, center.lng + dLng, center.lat + dLat];
}

function inRing(pt: Position, ring: Position[]): boolean {
  const [x, y] = pt;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    // 境界上は「含む」として扱う
    const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
    if (cross === 0 && x >= Math.min(xi, xj) && x <= Math.max(xi, xj) && y >= Math.min(yi, yj) && y <= Math.max(yi, yj)) return true;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** 点がポリゴンに含まれるか(外周の内側で、穴の内側ではない。境界上は含む)。 */
export const pointInPolygon = (pt: Position, rings: Position[][]): boolean => rings.length > 0 && inRing(pt, rings[0]!) && !rings.slice(1).some((h) => inRing(pt, h) && !onRingEdge(pt, h));
function onRingEdge([x, y]: Position, ring: Position[]): boolean {
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    if ((x - xi) * (yj - yi) - (y - yi) * (xj - xi) === 0 && x >= Math.min(xi, xj) && x <= Math.max(xi, xj) && y >= Math.min(yi, yj) && y <= Math.max(yi, yj)) return true;
  }
  return false;
}
/** 面を持つ図形(Polygon / MultiPolygon)が点を含むか。Point・Line は常に false。 */
export function geometryContainsPoint(g: Geometry, pt: Position): boolean {
  if (g.type === 'Polygon') return pointInPolygon(pt, g.coordinates);
  if (g.type === 'MultiPolygon') return g.coordinates.some((p) => pointInPolygon(pt, p));
  return false;
}

/** 線の長さ(m)。LineString / MultiLineString。 */
export function lengthMeters(g: Geometry): number {
  const len = (c: Position[]) => c.slice(1).reduce((s, p, i) => s + distanceMeters({ lng: c[i]![0], lat: c[i]![1] }, { lng: p[0], lat: p[1] }), 0);
  if (g.type === 'LineString') return len(g.coordinates);
  if (g.type === 'MultiLineString') return g.coordinates.reduce((s, l) => s + len(l), 0);
  return 0;
}
// 重心まわりの正距円筒図法で面積を求める。数十 km 程度までの図形なら誤差は小さい(広域・極付近は不向き)
function ringArea(ring: Position[], lat0: number): number {
  const R = 6_371_008.8, k = Math.cos((lat0 * Math.PI) / 180);
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
    s += xj * k * yi - xi * k * yj;
  }
  return Math.abs(s / 2) * ((Math.PI / 180) * R) ** 2;
}
/** 面積(平方メートル)。外周から穴を引く。Polygon / MultiPolygon 以外は 0。 */
export function areaSquareMeters(g: Geometry): number {
  const poly = (rings: Position[][]) => {
    const lat0 = (rings[0]!.reduce((s, p) => s + p[1], 0)) / rings[0]!.length;
    return ringArea(rings[0]!, lat0) - rings.slice(1).reduce((s, h) => s + ringArea(h, lat0), 0);
  };
  if (g.type === 'Polygon') return poly(g.coordinates);
  if (g.type === 'MultiPolygon') return g.coordinates.reduce((s, p) => s + poly(p), 0);
  return 0;
}
/** 代表点。Point はそのもの、他は頂点の平均(凹型の図形では図形の外に出ることがある)。 */
export function centroid(g: Geometry): LatLng {
  const ps = g.type === 'Polygon' || g.type === 'MultiPolygon' ? positions(g).slice(0, -1) : positions(g);
  return { lng: ps.reduce((s, p) => s + p[0], 0) / ps.length, lat: ps.reduce((s, p) => s + p[1], 0) / ps.length };
}
/** 座標の小数桁を丸める(既定 6 桁 ≒ 0.1m)。保存サイズと比較の安定のため。 */
export function roundCoordinates<G extends Geometry>(g: G, digits = 6): G {
  const f = 10 ** digits, r = (n: number) => Math.round(n * f) / f;
  const walk = (c: unknown): unknown => (typeof (c as number[])[0] === 'number' ? (c as number[]).map(r) : (c as unknown[]).map(walk));
  return { ...g, coordinates: walk(g.coordinates) } as G;
}

/**
 * 点から図形までの最短距離(m)。面の内側(穴の中は除く)なら 0、点・線・面の外側なら最も近い頂点または辺までの距離。
 * 点を原点とする局所の平面(正距円筒図法)で辺との距離を求めるので、数十 km 程度までなら誤差は小さい。
 */
export function distanceToGeometryMeters(g: Geometry, p: LatLng): number {
  if (g.type === 'Point') return distanceMeters(p, { lng: g.coordinates[0], lat: g.coordinates[1] });
  if (g.type === 'MultiPoint') return Math.min(...g.coordinates.map((c) => distanceMeters(p, { lng: c[0], lat: c[1] })));
  if (geometryContainsPoint(g, [p.lng, p.lat])) return 0; // 面の内側(境界上を含む)
  const m = (Math.PI / 180) * 6_371_008.8, k = Math.cos((p.lat * Math.PI) / 180);
  const xy = (c: Position): [number, number] => [(c[0] - p.lng) * k * m, (c[1] - p.lat) * m];
  const seg = (a: Position, b: Position) => {
    const [ax, ay] = xy(a), [bx, by] = xy(b);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len2)); // 原点(=点 p)から線分への射影
    return Math.hypot(ax + t * dx, ay + t * dy);
  };
  const lines: Position[][] = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
  let best = Infinity;
  for (const l of lines) for (let i = 1; i < l.length; i++) best = Math.min(best, seg(l[i - 1]!, l[i]!));
  return best;
}
