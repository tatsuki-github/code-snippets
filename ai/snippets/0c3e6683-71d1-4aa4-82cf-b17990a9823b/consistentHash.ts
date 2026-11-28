/**
 * コンシステントハッシュ（ハッシュリング）。キャッシュ・シャード・ワーカーへの振り分けで、ノードを増減しても
 * 移動するキーを最小限（1/N 程度）に抑える。仮想ノードで偏りを減らし、重み付けと複製先の取得に対応する。外部ライブラリ不要。
 */
/** FNV-1a 32bit + 仕上げの混ぜ（暗号用途ではない。同じ入力は常に同じ値） */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export class HashRing {
  private points: { hash: number; node: string }[] = [];
  private readonly weights = new Map<string, number>();
  /** vnodes: 重み 1 のノードあたりの仮想ノード数（多いほど均等。既定 160） */
  constructor(nodes: string[] = [], private readonly vnodes = 160) {
    if (!Number.isInteger(vnodes) || vnodes < 1) throw new RangeError('vnodes は 1 以上の整数にしてください');
    for (const n of nodes) this.add(n);
  }
  get nodes(): string[] {
    return [...this.weights.keys()];
  }
  add(node: string, weight = 1): void {
    if (!node) throw new Error('ノード名が空です');
    if (!(weight > 0) || !Number.isFinite(weight)) throw new RangeError('weight は正の数にしてください');
    if (this.weights.has(node)) this.remove(node);
    this.weights.set(node, weight);
    const count = Math.max(1, Math.round(this.vnodes * weight));
    for (let i = 0; i < count; i++) this.points.push({ hash: hash32(`${node}#${i}`), node });
    this.points.sort((a, b) => a.hash - b.hash || (a.node < b.node ? -1 : 1));
  }
  remove(node: string): boolean {
    if (!this.weights.delete(node)) return false;
    this.points = this.points.filter((p) => p.node !== node);
    return true;
  }
  /** キーの担当ノード。ノードが無ければ undefined */
  get(key: string): string | undefined {
    if (!this.points.length) return undefined;
    return this.points[this.indexOf(hash32(key))]!.node;
  }
  /** キーの担当ノードから時計回りに、重複しないノードを n 個（複製・フェイルオーバー先に） */
  getN(key: string, n: number): string[] {
    const out: string[] = [];
    if (!this.points.length) return out;
    const start = this.indexOf(hash32(key));
    for (let i = 0; i < this.points.length && out.length < Math.min(n, this.weights.size); i++) {
      const node = this.points[(start + i) % this.points.length]!.node;
      if (!out.includes(node)) out.push(node);
    }
    return out;
  }
  private indexOf(h: number): number {
    let lo = 0, hi = this.points.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.points[mid]!.hash < h) lo = mid + 1;
      else hi = mid;
    }
    return lo === this.points.length ? 0 : lo; // 末尾を超えたら先頭へ戻る（リング）
  }
}
