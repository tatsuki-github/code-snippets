/**
 * graphLayout — ナレッジグラフ表示の計算部分（力学モデルの配置・カメラの全体表示・近傍・最短経路。DOM 不要）
 *
 * 設計参考: d3-force（forceSimulation / forceLink / forceManyBody）, Sigma.js camera, Cytoscape.js fit
 * - forceLayout: 斥力 + ばね + 中心への引力で配置する。乱数は seed 固定で、同じ入力なら毎回同じ配置（SSR とテストで安定）
 * - 初期位置は黄金角のらせん（d3 と同じ考え方）。initial で前回の位置を渡すと、そこから続けて配置する
 * - fixed のノードは動かさない。孤立ノードや別の連結成分も中心への引力で画面内にまとまる
 * - fitView: 点の外接矩形が余白つきで画面に収まる平行移動と倍率（カメラの全体表示）
 * - zoomAt: カーソル位置を固定したまま拡大・縮小する。倍率は min〜max に収める
 * - shortestPath: 辺の数が最小の経路（幅優先探索）。directed で向きを考慮
 * - 斥力は全ペア計算（O(n²)）なので、目安は 500 ノードまで。それ以上はサーバー側で配置するか、表示を絞る
 */

export interface Point {
  x: number;
  y: number;
}

export interface LayoutNode {
  id: string;
  fixed?: Point;
}

export interface LayoutEdge {
  source: string;
  target: string;
  weight?: number;
}

export interface ForceOptions {
  /** 反復回数（既定 300） */
  iterations?: number;
  /** ばねの自然長（既定 80） */
  linkDistance?: number;
  /** 斥力の強さ（既定 3000） */
  repulsion?: number;
  /** 中心への引力（既定 0.01） */
  gravity?: number;
  /** 乱数の種（既定 1） */
  seed?: number;
  /** 前回の配置。ここにあるノードはその位置から始める */
  initial?: Record<string, Point>;
}

/** 種つき乱数（mulberry32）。0 以上 1 未満 */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ノードを力学モデルで配置し、id → 座標（原点が中心付近）を返す */
export function forceLayout(nodes: LayoutNode[], edges: LayoutEdge[], options: ForceOptions = {}): Record<string, Point> {
  const { iterations = 300, linkDistance = 80, repulsion = 3000, gravity = 0.01, seed = 1, initial = {} } = options;
  const n = nodes.length;
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const vx = new Float64Array(n);
  const vy = new Float64Array(n);
  const rand = seededRandom(seed);
  const golden = Math.PI * (3 - Math.sqrt(5));
  nodes.forEach((node, i) => {
    const start = node.fixed ?? initial[node.id];
    if (start && Number.isFinite(start.x) && Number.isFinite(start.y)) {
      xs[i] = start.x;
      ys[i] = start.y;
    } else {
      const r = (linkDistance / 4) * Math.sqrt(0.5 + i);
      const angle = i * golden + rand() * 0.1;
      xs[i] = r * Math.cos(angle);
      ys[i] = r * Math.sin(angle);
    }
  });
  const links = edges
    .map((e) => ({ a: index.get(e.source), b: index.get(e.target), w: e.weight ?? 1 }))
    .filter((l): l is { a: number; b: number; w: number } => l.a !== undefined && l.b !== undefined && l.a !== l.b);
  const degree = new Float64Array(n);
  for (const l of links) {
    degree[l.a]++;
    degree[l.b]++;
  }

  let alpha = 1;
  const decay = 1 - Math.pow(0.001, 1 / Math.max(1, iterations));
  for (let step = 0; step < iterations; step++) {
    // 斥力（近いほど強い）
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        let dx = xs[j] - xs[i];
        let dy = ys[j] - ys[i];
        let d2 = dx * dx + dy * dy;
        if (d2 < 1e-6) {
          // 同じ位置に重なったら少しずらす
          dx = (rand() - 0.5) * 1e-3;
          dy = (rand() - 0.5) * 1e-3;
          d2 = dx * dx + dy * dy;
        }
        const f = (repulsion * alpha) / Math.max(d2, 25);
        const d = Math.sqrt(d2);
        vx[i] -= (dx / d) * f;
        vy[i] -= (dy / d) * f;
        vx[j] += (dx / d) * f;
        vy[j] += (dy / d) * f;
      }
    // ばね（次数の大きいノードほど動きにくい）
    for (const { a, b, w } of links) {
      const dx = xs[b] - xs[a];
      const dy = ys[b] - ys[a];
      const d = Math.sqrt(dx * dx + dy * dy) || 1e-3;
      const f = ((d - linkDistance) / d) * alpha * 0.3 * Math.min(3, w);
      const bias = degree[a] / (degree[a] + degree[b]);
      vx[a] += dx * f * (1 - bias);
      vy[a] += dy * f * (1 - bias);
      vx[b] -= dx * f * bias;
      vy[b] -= dy * f * bias;
    }
    for (let i = 0; i < n; i++) {
      if (nodes[i].fixed) {
        vx[i] = 0;
        vy[i] = 0;
        continue;
      }
      vx[i] -= xs[i] * gravity * alpha;
      vy[i] -= ys[i] * gravity * alpha;
      xs[i] += vx[i];
      ys[i] += vy[i];
      vx[i] *= 0.6;
      vy[i] *= 0.6;
    }
    alpha *= 1 - decay;
  }
  const out: Record<string, Point> = {};
  nodes.forEach((node, i) => {
    out[node.id] = { x: Number(xs[i].toFixed(2)), y: Number(ys[i].toFixed(2)) };
  });
  return out;
}

/** 画面座標 = ワールド座標 × k + (x, y) */
export interface View {
  x: number;
  y: number;
  k: number;
}

/** 点がすべて余白つきで収まるカメラ。点がなければ原点を中央に置く */
export function fitView(points: Point[], width: number, height: number, padding = 40, maxScale = 2, minScale = 0.05): View {
  if (points.length === 0) return { x: width / 2, y: height / 2, k: 1 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const w = Math.max(1, x1 - x0);
  const h = Math.max(1, y1 - y0);
  const k = clamp(Math.min((width - padding * 2) / w, (height - padding * 2) / h), minScale, maxScale);
  return { k, x: width / 2 - ((x0 + x1) / 2) * k, y: height / 2 - ((y0 + y1) / 2) * k };
}

/** 画面上の (cx, cy) を固定したまま factor 倍する */
export function zoomAt(view: View, factor: number, cx: number, cy: number, minScale = 0.1, maxScale = 4): View {
  const k = clamp(view.k * factor, minScale, maxScale);
  const r = k / view.k;
  return { k, x: cx - (cx - view.x) * r, y: cy - (cy - view.y) * r };
}

/** ワールド座標の点を画面の (cx, cy) に置く */
export function centerOn(view: View, p: Point, cx: number, cy: number, k = view.k): View {
  return { k, x: cx - p.x * k, y: cy - p.y * k };
}

/** 向きを問わず隣接するノード */
export function neighborsOf(id: string, edges: LayoutEdge[]): Set<string> {
  const out = new Set<string>();
  for (const e of edges) {
    if (e.source === id && e.target !== id) out.add(e.target);
    else if (e.target === id && e.source !== id) out.add(e.source);
  }
  return out;
}

/** 辺の数が最小の経路（from と to を含む）。見つからなければ null */
export function shortestPath(edges: LayoutEdge[], from: string, to: string, directed = false): string[] | null {
  if (from === to) return [from];
  const adj = new Map<string, string[]>();
  const add = (a: string, b: string) => adj.set(a, [...(adj.get(a) ?? []), b]);
  for (const e of edges) {
    add(e.source, e.target);
    if (!directed) add(e.target, e.source);
  }
  const prev = new Map<string, string>([[from, from]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift() as string;
    for (const next of adj.get(cur) ?? []) {
      if (prev.has(next)) continue;
      prev.set(next, cur);
      if (next === to) {
        const path = [to];
        while (path[0] !== from) path.unshift(prev.get(path[0]) as string);
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

/** 経路上で隣り合う 2 ノードの組（向きを問わない）を "a|b" のキーで返す */
export function pathPairs(path: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 1; i < path.length; i++) out.add(pairKey(path[i - 1], path[i]));
  return out;
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}
