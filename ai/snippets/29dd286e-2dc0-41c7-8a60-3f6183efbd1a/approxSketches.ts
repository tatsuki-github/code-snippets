/**
 * 確率的データ構造（スケッチ）: 巨大なログ・イベントを、一定のメモリで近似集計する。どれも別々に集計した結果を merge できる。
 *
 * - HyperLogLog: 異なる値の数（ユニークユーザー数など）。精度 p（2^p 個のレジスタ）で標準誤差 ≈ 1.04 / √(2^p)。
 *   少ないうちは linear counting に切り替えて正確に近い値を返す
 * - BloomFilter: 「見たことがあるか」。偽陽性（見ていないのに「ある」）はあるが偽陰性は無い。件数と許容誤り率から大きさを決める
 * - CountMinSketch: 値ごとの出現回数の上限付き近似（実際より少なくは数えない）
 * - TopK（Space-Saving）: 出現回数の上位 k 件。誤差の上限（error）付き
 * - ハッシュは 32 bit の MurmurHash3 を 2 つの種で使う（暗号用ではない。攻撃者が値を選べる入力には向かない）
 */

const enc = new TextEncoder();

/** MurmurHash3 x86 32 bit */
export function murmur3(input: string | Uint8Array, seed = 0): number {
  const data = typeof input === 'string' ? enc.encode(input) : input;
  let h = seed >>> 0;
  const c1 = 0xcc9e2d51;
  const c2 = 0x1b873593;
  const n = data.length & ~3;
  for (let i = 0; i < n; i += 4) {
    let k = data[i]! | (data[i + 1]! << 8) | (data[i + 2]! << 16) | (data[i + 3]! << 24);
    k = Math.imul(k, c1);
    k = (k << 15) | (k >>> 17);
    k = Math.imul(k, c2);
    h ^= k;
    h = (h << 13) | (h >>> 19);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  let k = 0;
  switch (data.length & 3) {
    case 3:
      k ^= data[n + 2]! << 16;
    // falls through
    case 2:
      k ^= data[n + 1]! << 8;
    // falls through
    case 1:
      k ^= data[n]!;
      k = Math.imul(k, c1);
      k = (k << 15) | (k >>> 17);
      k = Math.imul(k, c2);
      h ^= k;
  }
  h ^= data.length;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export class HyperLogLog {
  readonly registers: Uint8Array;
  private readonly m: number;
  constructor(readonly precision = 14) {
    if (!Number.isInteger(precision) || precision < 4 || precision > 16) throw new RangeError('precision must be 4..16');
    this.m = 1 << precision;
    this.registers = new Uint8Array(this.m);
  }
  add(value: string): this {
    // 2 つの 32 bit ハッシュから、先頭 p bit を番地、残りの 64 - p bit の先頭の 0 の数 + 1 を値にする
    const h1 = murmur3(value, 0x9747b28c);
    const h2 = murmur3(value, 0x5bd1e995);
    const idx = h1 >>> (32 - this.precision);
    const restHigh = (h1 << this.precision) >>> 0; // 残りの上位（32 - p bit）
    let rank: number;
    if (restHigh !== 0) rank = Math.clz32(restHigh) + 1;
    else rank = 32 - this.precision + (h2 === 0 ? 32 : Math.clz32(h2)) + 1;
    if (rank > this.registers[idx]!) this.registers[idx] = rank;
    return this;
  }
  count(): number {
    const m = this.m;
    let sum = 0;
    let zeros = 0;
    for (const r of this.registers) {
      sum += 2 ** -r;
      if (r === 0) zeros++;
    }
    const alpha = m === 16 ? 0.673 : m === 32 ? 0.697 : m === 64 ? 0.709 : 0.7213 / (1 + 1.079 / m);
    const raw = (alpha * m * m) / sum;
    if (raw <= 2.5 * m && zeros > 0) return Math.round(m * Math.log(m / zeros)); // 少ない件数は linear counting
    return Math.round(raw);
  }
  merge(other: HyperLogLog): this {
    if (other.precision !== this.precision) throw new RangeError('precision mismatch');
    for (let i = 0; i < this.m; i++) if (other.registers[i]! > this.registers[i]!) this.registers[i] = other.registers[i]!;
    return this;
  }
  /** 保存・転送用（バイト列） */
  toBytes(): Uint8Array {
    return Uint8Array.of(this.precision, ...this.registers);
  }
  static fromBytes(b: Uint8Array): HyperLogLog {
    const h = new HyperLogLog(b[0]);
    if (b.length !== h.registers.length + 1) throw new RangeError('invalid HyperLogLog bytes');
    h.registers.set(b.subarray(1));
    return h;
  }
}

export class BloomFilter {
  readonly bits: Uint8Array;
  readonly size: number;
  readonly hashes: number;
  constructor(expectedItems: number, falsePositiveRate = 0.01) {
    if (!(expectedItems > 0) || !(falsePositiveRate > 0 && falsePositiveRate < 1)) throw new RangeError('invalid bloom filter parameters');
    this.size = Math.max(8, Math.ceil((-expectedItems * Math.log(falsePositiveRate)) / Math.LN2 ** 2));
    this.hashes = Math.max(1, Math.round((this.size / expectedItems) * Math.LN2));
    this.bits = new Uint8Array(Math.ceil(this.size / 8));
  }
  private *positions(value: string) {
    // Kirsch–Mitzenmacher: 2 つのハッシュから k 個の位置を作る
    const a = murmur3(value, 0);
    const b = murmur3(value, a) | 1;
    for (let i = 0; i < this.hashes; i++) yield ((a + Math.imul(i, b)) >>> 0) % this.size;
  }
  add(value: string): this {
    for (const p of this.positions(value)) this.bits[p >> 3]! |= 1 << (p & 7);
    return this;
  }
  /** false なら確実に未登録。true は「たぶん登録済み」 */
  has(value: string): boolean {
    for (const p of this.positions(value)) if (!(this.bits[p >> 3]! & (1 << (p & 7)))) return false;
    return true;
  }
  merge(other: BloomFilter): this {
    if (other.size !== this.size || other.hashes !== this.hashes) throw new RangeError('bloom filter shape mismatch');
    for (let i = 0; i < this.bits.length; i++) this.bits[i]! |= other.bits[i]!;
    return this;
  }
}

export class CountMinSketch {
  readonly table: Uint32Array;
  readonly width: number;
  readonly depth: number;
  total = 0;
  /** epsilon: 誤差の幅（総数に対する割合）、delta: その幅を超える確率 */
  constructor(epsilon = 0.001, delta = 0.01) {
    this.width = Math.ceil(Math.E / epsilon);
    this.depth = Math.ceil(Math.log(1 / delta));
    this.table = new Uint32Array(this.width * this.depth);
  }
  private idx(value: string, row: number) {
    return row * this.width + (murmur3(value, row * 0x9e3779b1) % this.width);
  }
  add(value: string, count = 1): this {
    for (let r = 0; r < this.depth; r++) this.table[this.idx(value, r)]! += count;
    this.total += count;
    return this;
  }
  /** 実際の回数以上の値（多めに見積もる） */
  estimate(value: string): number {
    let min = Infinity;
    for (let r = 0; r < this.depth; r++) min = Math.min(min, this.table[this.idx(value, r)]!);
    return min;
  }
  merge(other: CountMinSketch): this {
    if (other.width !== this.width || other.depth !== this.depth) throw new RangeError('count-min shape mismatch');
    for (let i = 0; i < this.table.length; i++) this.table[i]! += other.table[i]!;
    this.total += other.total;
    return this;
  }
}

/** 上位 k 件（Space-Saving 法）。容量は k より大きく取るほど正確（既定 10k） */
export class TopK {
  private counts = new Map<string, { count: number; error: number }>();
  constructor(readonly k: number, readonly capacity = Math.max(k * 10, 100)) {}
  add(value: string, n = 1): this {
    const e = this.counts.get(value);
    if (e) e.count += n;
    else if (this.counts.size < this.capacity) this.counts.set(value, { count: n, error: 0 });
    else {
      // 最小の項目を置き換える。置き換えた値の誤差はその最小値まで
      let minKey = '';
      let min = Infinity;
      for (const [key, v] of this.counts) if (v.count < min) [minKey, min] = [key, v.count];
      this.counts.delete(minKey);
      this.counts.set(value, { count: min + n, error: min });
    }
    return this;
  }
  /** count は上限、count - error は下限 */
  top(): { value: string; count: number; error: number }[] {
    return [...this.counts].map(([value, v]) => ({ value, ...v })).sort((a, b) => b.count - a.count || (a.value < b.value ? -1 : 1)).slice(0, this.k);
  }
}
