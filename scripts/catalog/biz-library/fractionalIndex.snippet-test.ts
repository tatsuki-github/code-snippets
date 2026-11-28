import { describe, expect, it } from 'vitest';
import { OrderKeyError, keyBetween, keyForMove, keysBetween } from './fractionalIndex';

describe('fractionalIndex', () => {
  it('最初のキーと、先頭・末尾への追加', () => {
    const first = keyBetween(null, null);
    expect(first).toBe('V');
    expect(keyBetween(first, null) > first).toBe(true);
    expect(keyBetween(null, first) < first).toBe(true);
  });
  it('間に入れたキーは 2 つの間に収まる（既知の値）', () => {
    expect(keyBetween('a', 'c')).toBe('b');
    expect(keyBetween('a', 'b') > 'a' && keyBetween('a', 'b') < 'b').toBe(true);
    expect(keyBetween('V', 'W')).toBe('VV'); // 隣り合う桁のときは、1 桁ふやして中央（V + V）
  });
  it('同じ場所に何度入れても昇順を保ち、末尾が 0 にならない（1000 回の挿入）', () => {
    let keys: string[] = [keyBetween(null, null)];
    for (let i = 0; i < 1000; i++) {
      const at = (i * 7919) % (keys.length + 1); // 擬似ランダムな位置
      keys.splice(at, 0, keyBetween(keys[at - 1] ?? null, keys[at] ?? null));
    }
    expect([...keys].sort()).toEqual(keys);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((k) => !k.endsWith('0'))).toBe(true);
  });
  it('常に先頭へ・常に末尾へ・常に同じ隙間へ入れ続けても破綻しない（長さは緩やかに伸びる）', () => {
    let k: string | null = null, last = keyBetween(null, null);
    for (let i = 0; i < 200; i++) { k = keyBetween(null, last); last = k; }
    let e = keyBetween(null, null);
    for (let i = 0; i < 200; i++) e = keyBetween(e, null);
    let lo = 'a', hi = 'b';
    for (let i = 0; i < 200; i++) hi = keyBetween(lo, hi);
    expect(hi > lo && hi < 'b').toBe(true);
    expect(hi.length).toBeLessThan(250);
  });
  it('n 個をまとめて: 昇順で、両端の外に出ない', () => {
    const ks = keysBetween('a', 'z', 10);
    expect(ks).toHaveLength(10);
    expect([...ks].sort()).toEqual(ks);
    expect(ks[0]! > 'a' && ks.at(-1)! < 'z').toBe(true);
    expect(keysBetween(null, null, 0)).toEqual([]);
    expect(keysBetween(null, null, 100).every((k, i, a) => i === 0 || a[i - 1]! < k)).toBe(true);
  });
  it('並べ替え: 先頭を末尾へ・末尾を先頭へ・中ほど', () => {
    const keys = keysBetween(null, null, 5);
    const apply = (from: number, to: number) => {
      const k = keyForMove(keys, from, to);
      const arr = keys.map((x, i) => ({ id: i, key: i === from ? k : x })).sort((p, q) => (p.key < q.key ? -1 : 1));
      return arr.map((x) => x.id);
    };
    expect(apply(0, 4)).toEqual([1, 2, 3, 4, 0]);
    expect(apply(4, 0)).toEqual([4, 0, 1, 2, 3]);
    expect(apply(1, 3)).toEqual([0, 2, 3, 1, 4]);
    expect(apply(2, 2)).toEqual([0, 1, 2, 3, 4]);
  });
  it('不正な入力は例外', () => {
    expect(() => keyBetween('b', 'a')).toThrow(OrderKeyError);
    expect(() => keyBetween('a', 'a')).toThrow(OrderKeyError);
    expect(() => keyBetween('a0', null)).toThrow(OrderKeyError);
    expect(() => keyBetween('a!', null)).toThrow(OrderKeyError);
    expect(() => keysBetween(null, null, -1)).toThrow(OrderKeyError);
    expect(() => keyForMove(['a'], 0, 1)).toThrow(OrderKeyError);
  });
});
