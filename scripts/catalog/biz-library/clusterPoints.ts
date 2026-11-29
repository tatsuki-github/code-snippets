/**
 * 地図のピンのまとめ表示（クラスタリング）の計算。外部ライブラリ不要。ズームレベルごとに、画面上で近いピンを 1 つの丸（件数つき）にまとめる。
 * Web メルカトル（地図タイル）の画面座標で、ID 順に「まだどこにも入っていないピン」を起点にし、起点から radiusPx 以内のピンを同じ丸にまとめる
 * （格子で区切る方式と違い、格子の境目で近いピンが分かれることがない）。まとめた位置は、ピンの緯度経度の平均。
 * ズームが最大（既定 18）以上のときは、まとめずにすべて別々に返す。入力の並びに依らず、同じ入力なら同じ結果になる。
 */
export class ClusterError extends Error {}
const fail = (m: string): never => { throw new ClusterError(m); };

export type Point = { id: string; lat: number; lng: number };
export type Cluster = { id: string; count: number; lat: number; lng: number; members: string[] };

const MAX_LAT = 85.0511287798;
function project(p: Point, zoom: number) {
  const scale = 256 * 2 ** zoom;
  const sin = Math.sin((p.lat * Math.PI) / 180);
  return { x: ((p.lng + 180) / 360) * scale, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale };
}

export function clusterPoints(points: readonly Point[], zoom: number, o: { radiusPx?: number; maxZoom?: number } = {}): Cluster[] {
  const radius = o.radiusPx ?? 60, maxZoom = o.maxZoom ?? 18;
  if (!Number.isFinite(zoom) || zoom < 0 || zoom > 24) fail('ズームは 0〜24 で指定してください');
  if (!(radius > 0) || !Number.isFinite(radius)) fail('radiusPx は正の数で指定してください');
  const ids = new Set<string>();
  for (const p of points) {
    if (!p.id || ids.has(p.id)) fail(`ピンの ID が空か重複しています: ${p.id}`);
    ids.add(p.id);
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > MAX_LAT || p.lng < -180 || p.lng > 180) fail(`緯度経度が範囲外です: ${p.id}`);
  }
  const sorted = [...points].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (zoom >= maxZoom) return sorted.map((p) => ({ id: p.id, count: 1, lat: p.lat, lng: p.lng, members: [p.id] }));
  const pixels = sorted.map((p) => project(p, zoom));
  // 近くの探索を速くするため、radiusPx 四方の格子に入れておく（探すのは周囲 9 マスだけ）
  const grid = new Map<string, number[]>();
  const cellOf = (i: number) => [Math.floor(pixels[i]!.x / radius), Math.floor(pixels[i]!.y / radius)] as const;
  sorted.forEach((_, i) => { const [cx, cy] = cellOf(i); (grid.get(`${cx}:${cy}`) ?? grid.set(`${cx}:${cy}`, []).get(`${cx}:${cy}`)!).push(i); });
  const taken = new Array<boolean>(sorted.length).fill(false);
  const clusters: Cluster[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (taken[i]) continue;
    const [cx, cy] = cellOf(i);
    const group: Point[] = [];
    const near: number[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of grid.get(`${cx + dx}:${cy + dy}`) ?? []) {
      if (!taken[j] && Math.hypot(pixels[j]!.x - pixels[i]!.x, pixels[j]!.y - pixels[i]!.y) <= radius) near.push(j);
    }
    near.sort((x, y) => x - y);
    for (const j of near) { taken[j] = true; group.push(sorted[j]!); }
    if (group.length === 1) { clusters.push({ id: group[0]!.id, count: 1, lat: group[0]!.lat, lng: group[0]!.lng, members: [group[0]!.id] }); continue; }
    const lat = group.reduce((t, p) => t + p.lat, 0) / group.length;
    const lng = group.reduce((t, p) => t + p.lng, 0) / group.length;
    clusters.push({ id: `cluster:${group[0]!.id}+${group.length - 1}`, count: group.length, lat, lng, members: group.map((p) => p.id) });
  }
  return clusters;
}
