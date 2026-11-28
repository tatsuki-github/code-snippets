import { describe, expect, it } from 'vitest';
import { HashRing, hash32 } from './consistentHash';

const keys = Array.from({ length: 20000 }, (_, i) => `key-${i}`);
const owners = (r: HashRing) => keys.map((k) => r.get(k)!);

describe('consistentHash', () => {
  it('同じキーは常に同じノード。ノードが無ければ undefined', () => {
    const r = new HashRing(['a', 'b', 'c']);
    expect(r.get('x')).toBe(r.get('x'));
    expect(new HashRing().get('x')).toBeUndefined();
    expect(hash32('abc')).toBe(hash32('abc'));
  });
  it('偏りが小さい: 4 ノードで各ノードが 25% ± 4 ポイント', () => {
    const r = new HashRing(['a', 'b', 'c', 'd']);
    const count = new Map<string, number>();
    for (const o of owners(r)) count.set(o, (count.get(o) ?? 0) + 1);
    for (const n of r.nodes) expect(Math.abs(count.get(n)! / keys.length - 0.25)).toBeLessThan(0.04);
  });
  it('ノードを足すと、移るキーは新しいノードへだけ。割合は約 1/(N+1)', () => {
    const r = new HashRing(['a', 'b', 'c', 'd']);
    const before = owners(r);
    r.add('e');
    const after = owners(r);
    const moved = keys.filter((_, i) => before[i] !== after[i]);
    expect(keys.every((_, i) => before[i] === after[i] || after[i] === 'e')).toBe(true);
    expect(moved.length / keys.length).toBeGreaterThan(0.14);
    expect(moved.length / keys.length).toBeLessThan(0.26); // 理想は 20%
  });
  it('ノードを外すと、そのノードのキーだけが移る', () => {
    const r = new HashRing(['a', 'b', 'c', 'd']);
    const before = owners(r);
    expect(r.remove('c')).toBe(true);
    expect(r.remove('c')).toBe(false);
    const after = owners(r);
    expect(keys.every((_, i) => before[i] === 'c' || before[i] === after[i])).toBe(true);
    expect(after.includes('c')).toBe(false);
  });
  it('重み 2 のノードは約 2 倍のキーを受け持つ', () => {
    const r = new HashRing(['a', 'b']);
    r.add('big', 2);
    const share = owners(r).filter((o) => o === 'big').length / keys.length;
    expect(share).toBeGreaterThan(0.44);
    expect(share).toBeLessThan(0.56);
  });
  it('getN: 重複しないノードを先頭が担当ノードになる順で返す。ノード数より多くは返さない', () => {
    const r = new HashRing(['a', 'b', 'c']);
    for (const k of keys.slice(0, 200)) {
      const three = r.getN(k, 3);
      expect(new Set(three).size).toBe(3);
      expect(three[0]).toBe(r.get(k));
    }
    expect(r.getN('x', 10)).toHaveLength(3);
    expect(new HashRing().getN('x', 2)).toEqual([]);
  });
  it('同じノードを再登録しても二重にならない。不正な値は例外', () => {
    const r = new HashRing(['a', 'b']);
    const before = owners(r);
    r.add('a');
    expect(r.nodes).toEqual(['b', 'a']);
    expect(owners(r)).toEqual(before);
    expect(() => r.add('')).toThrow();
    expect(() => r.add('z', 0)).toThrow(RangeError);
    expect(() => new HashRing([], 0)).toThrow(RangeError);
  });
});
