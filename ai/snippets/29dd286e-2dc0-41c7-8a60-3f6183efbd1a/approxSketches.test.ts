import { describe, expect, it } from 'vitest';
import { BloomFilter, CountMinSketch, HyperLogLog, TopK, murmur3 } from './approxSketches';

describe('murmur3', () => {
  it('公開されている MurmurHash3 x86_32 のテストベクトルと一致する', () => {
    expect(murmur3('', 0)).toBe(0);
    expect(murmur3('', 1)).toBe(0x514e28b7);
    expect(murmur3('', 0xffffffff)).toBe(0x81f16f39);
    expect(murmur3(new Uint8Array([0xff, 0xff, 0xff, 0xff]), 0)).toBe(0x76293b50);
    expect(murmur3(new Uint8Array([0x21, 0x43, 0x65, 0x87]), 0)).toBe(0xf55b516b);
    expect(murmur3(new Uint8Array([0x21, 0x43, 0x65]), 0)).toBe(0x7e4a8634);
    expect(murmur3('Hello, world!', 0x9747b28c)).toBe(0x24884cba);
    expect(murmur3('The quick brown fox jumps over the lazy dog', 0x9747b28c)).toBe(0x2fa826cd);
  });
});

describe('HyperLogLog', () => {
  it('少数から 100 万件まで誤差 3% 以内（p=14）。同じ値を何度足しても増えない', () => {
    for (const n of [1, 10, 1000, 50_000, 1_000_000]) {
      const h = new HyperLogLog(14);
      for (let i = 0; i < n; i++) h.add(`id-${i}`);
      for (let i = 0; i < Math.min(n, 1000); i++) h.add(`id-${i}`);
      expect(Math.abs(h.count() - n) / n, `n=${n}`).toBeLessThan(n < 100 ? 0.01 : 0.03);
    }
    expect(new HyperLogLog(10).count()).toBe(0);
  });
  it('merge は和集合のユニーク数。保存して戻せる。精度が違うものは merge できない', () => {
    const a = new HyperLogLog(12);
    const b = new HyperLogLog(12);
    for (let i = 0; i < 20_000; i++) a.add(`u${i}`);
    for (let i = 10_000; i < 30_000; i++) b.add(`u${i}`);
    expect(Math.abs(a.merge(b).count() - 30_000) / 30_000).toBeLessThan(0.05);
    expect(HyperLogLog.fromBytes(a.toBytes()).count()).toBe(a.count());
    expect(() => a.merge(new HyperLogLog(10))).toThrow(RangeError);
    expect(() => new HyperLogLog(3)).toThrow(RangeError);
  });
});

describe('BloomFilter', () => {
  it('偽陰性は無く、偽陽性率はほぼ指定どおり', () => {
    const f = new BloomFilter(10_000, 0.01);
    for (let i = 0; i < 10_000; i++) f.add(`in-${i}`);
    for (let i = 0; i < 10_000; i++) expect(f.has(`in-${i}`)).toBe(true);
    let fp = 0;
    for (let i = 0; i < 20_000; i++) if (f.has(`out-${i}`)) fp++;
    expect(fp / 20_000).toBeLessThan(0.02);
    expect(f.hashes).toBe(7);
    const g = new BloomFilter(10_000, 0.01).add('x');
    expect(f.merge(g).has('x')).toBe(true);
    expect(() => f.merge(new BloomFilter(10, 0.5))).toThrow(RangeError);
    expect(() => new BloomFilter(0)).toThrow(RangeError);
  });
});

describe('CountMinSketch / TopK', () => {
  // 偏りのある分布: 値 i の出現回数は 1000 / (i + 1)
  const stream: string[] = [];
  for (let i = 0; i < 200; i++) for (let j = 0; j < Math.floor(1000 / (i + 1)); j++) stream.push(`v${i}`);
  for (let i = stream.length - 1; i > 0; i--) {
    const j = (i * 7919) % (i + 1);
    [stream[i], stream[j]] = [stream[j]!, stream[i]!];
  }
  it('Count-Min は少なく数えず、誤差は epsilon × 総数 以内', () => {
    const cm = new CountMinSketch(0.001, 0.01);
    for (const v of stream) cm.add(v);
    for (let i = 0; i < 200; i += 17) {
      const truth = Math.floor(1000 / (i + 1));
      const est = cm.estimate(`v${i}`);
      expect(est).toBeGreaterThanOrEqual(truth);
      expect(est - truth).toBeLessThanOrEqual(Math.ceil(0.001 * cm.total));
    }
    const other = new CountMinSketch(0.001, 0.01).add('v0', 5);
    expect(cm.merge(other).estimate('v0')).toBeGreaterThanOrEqual(1005);
  });
  it('TopK は容量が小さくても上位の順番を当て、count-error ≦ 真の値 ≦ count', () => {
    const t = new TopK(5, 50);
    for (const v of stream) t.add(v);
    const top = t.top();
    expect(top.map((x) => x.value)).toEqual(['v0', 'v1', 'v2', 'v3', 'v4']);
    for (const x of top) {
      const truth = Math.floor(1000 / (Number(x.value.slice(1)) + 1));
      expect(x.count - x.error).toBeLessThanOrEqual(truth);
      expect(x.count).toBeGreaterThanOrEqual(truth);
    }
  });
});
