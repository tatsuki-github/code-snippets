/**
 * 巡回ルートの並び替え（配送・訪問営業・点検の回る順番）。最近傍法で初期の順を作り、2-opt で交差や遠回りを取り除く。
 * 距離は平面（x, y）か緯度経度（ハーバーサイン・メートル）。出発地の固定、出発地に戻る/戻らないを選べる。
 * 数十〜数百か所向けの実用的な近似解（最短保証はない）。外部ライブラリ不要。
 */
export type Point = { id: string; x: number; y: number }; // 平面: x,y。緯度経度: x=経度, y=緯度
export type Metric = 'euclid' | 'haversine';

const R = 6_371_008.8; // 地球の平均半径（m）
const rad = (d: number) => (d * Math.PI) / 180;
export function distance(a: Point, b: Point, metric: Metric = 'euclid'): number {
  if (metric === 'euclid') return Math.hypot(a.x - b.x, a.y - b.y);
  const dLat = rad(b.y - a.y), dLon = rad(b.x - a.x);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.y)) * Math.cos(rad(b.y)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function routeLength(order: Point[], metric: Metric = 'euclid', closed = false): number {
  let d = 0;
  for (let i = 1; i < order.length; i++) d += distance(order[i - 1]!, order[i]!, metric);
  return closed && order.length > 2 ? d + distance(order.at(-1)!, order[0]!, metric) : d;
}

export type RouteOptions = { metric?: Metric; /** 出発地の id（先頭に固定）。省略すると先頭の点 */ startId?: string; /** 出発地に戻る（周回）か */ closed?: boolean; maxPasses?: number };
export function optimizeRoute(points: Point[], o: RouteOptions = {}): { order: Point[]; length: number } {
  if (new Set(points.map((p) => p.id)).size !== points.length) throw new Error('id が重複しています');
  if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) throw new Error('座標が数値ではありません');
  if (o.metric === 'haversine' && points.some((p) => Math.abs(p.y) > 90 || Math.abs(p.x) > 180)) throw new Error('緯度は ±90、経度は ±180 の範囲にしてください');
  const metric = o.metric ?? 'euclid', closed = o.closed ?? false;
  if (points.length <= 2) return { order: [...points], length: routeLength(points, metric, closed) };
  const start = o.startId === undefined ? 0 : points.findIndex((p) => p.id === o.startId);
  if (start < 0) throw new Error(`出発地がありません: ${o.startId}`);
  // 最近傍法（同じ距離なら id の小さい方で、結果を決定的に）
  const left = points.filter((_, i) => i !== start);
  const route = [points[start]!];
  while (left.length) {
    let best = 0;
    for (let i = 1; i < left.length; i++) {
      const di = distance(route.at(-1)!, left[i]!, metric), db = distance(route.at(-1)!, left[best]!, metric);
      if (di < db - 1e-12 || (Math.abs(di - db) <= 1e-12 && left[i]!.id < left[best]!.id)) best = i;
    }
    route.push(left.splice(best, 1)[0]!);
  }
  // 2-opt: 区間を反転して短くなる限り繰り返す（先頭は動かさない）
  const n = route.length;
  const d = (a: Point, b: Point) => distance(a, b, metric);
  for (let pass = 0, improved = true; improved && pass < (o.maxPasses ?? 50); pass++) {
    improved = false;
    for (let i = 1; i < n - 1; i++) {
      for (let j = i + 1; j < n; j++) {
        const a = route[i - 1]!, b = route[i]!, c = route[j]!, e = j + 1 < n ? route[j + 1]! : closed ? route[0]! : undefined;
        const before = d(a, b) + (e ? d(c, e) : 0), after = d(a, c) + (e ? d(b, e) : 0);
        if (after < before - 1e-9) {
          route.splice(i, j - i + 1, ...route.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    }
  }
  return { order: route, length: routeLength(route, metric, closed) };
}
