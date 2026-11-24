import { describe, expect, it } from 'vitest';
import { closed, coverage, gaps, intersect, ipv4FromNum, ipv4Range, maxOverlap, normalize, subtract, totalLength, union, type Interval } from './intervalOps';

describe('normalize / union / intersect / subtract', () => {
  it('重なる・接する区間をまとめ、空・逆向き・NaN は捨てる', () => {
    expect(normalize([[5, 7], [1, 3], [3, 4], [6, 10], [8, 8], [9, 2], [NaN, 1]])).toEqual([[1, 4], [5, 10]]);
    expect(union([[1, 2]], [[2, 3], [5, 6]])).toEqual([[1, 3], [5, 6]]);
    expect(intersect([[0, 10], [20, 30]], [[5, 25], [28, 40]])).toEqual([[5, 10], [20, 25], [28, 30]]);
    expect(subtract([[0, 10]], [[2, 3], [5, 7], [9, 12]])).toEqual([[0, 2], [3, 5], [7, 9]]);
    expect(subtract([[0, 10]], [[-5, 20]])).toEqual([]);
    expect(subtract([[0, 5], [10, 15]], [[4, 11]])).toEqual([[0, 4], [11, 15]]);
    const input: Interval[] = [[3, 4], [1, 2]];
    normalize(input);
    expect(input).toEqual([[3, 4], [1, 2]]); // 入力を変えない
  });

  it('ランダムな区間で、1 点ずつ調べた結果と一致する', () => {
    let seed = 9;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const gen = () => Array.from({ length: Math.floor(r() * 6) }, () => {
      const a = Math.floor(r() * 50);
      return [a, a + Math.floor(r() * 15)] as Interval;
    });
    const has = (l: Interval[], x: number) => l.some(([a, b]) => a <= x && x < b);
    for (let t = 0; t < 300; t++) {
      const a = gen();
      const b = gen();
      for (let x = 0; x < 70; x++) {
        expect(has(union(a, b), x)).toBe(has(a, x) || has(b, x));
        expect(has(intersect(a, b), x)).toBe(has(a, x) && has(b, x));
        expect(has(subtract(a, b), x)).toBe(has(a, x) && !has(b, x));
      }
      expect(totalLength(a)).toBe(Array.from({ length: 70 }, (_, x) => has(a, x)).filter(Boolean).length);
    }
  });
});

describe('gaps / coverage / maxOverlap', () => {
  it('隙間（最短の長さつき）と重なりの本数', () => {
    expect(gaps([[2, 3], [5, 9]], [0, 10])).toEqual([[0, 2], [3, 5], [9, 10]]);
    expect(gaps([[2, 3], [5, 9]], [0, 10], 2)).toEqual([[0, 2], [3, 5]]);
    expect(coverage([[0, 10], [5, 15], [10, 20]])).toEqual([{ at: 0, count: 1 }, { at: 5, count: 2 }, { at: 15, count: 1 }, { at: 20, count: 0 }]);
    expect(maxOverlap([[0, 10], [5, 15], [6, 7], [12, 14], [12, 13]])).toEqual({ count: 3, during: [[6, 7], [12, 13]] });
    expect(maxOverlap([])).toEqual({ count: 0, during: [] });
  });
});

describe('closed / ipv4Range', () => {
  it('整数の閉区間（番号の範囲）', () => {
    expect(closed(normalize, [[1, 3], [4, 6], [9, 9]])).toEqual([[1, 6], [9, 9]]); // 3 と 4 はつながる
    expect(closed(subtract, [[1, 100]], [[10, 19], [50, 50]])).toEqual([[1, 9], [20, 49], [51, 100]]);
  });
  it('CIDR と範囲表記を区間にし、戻せる', () => {
    expect(ipv4Range('192.168.1.77/24').map(ipv4FromNum)).toEqual(['192.168.1.0', '192.168.2.0']);
    expect(ipv4Range('0.0.0.0/0')).toEqual([0, 2 ** 32]);
    expect(ipv4Range('10.0.0.1-10.0.0.9')).toEqual([167772161, 167772170]);
    expect(ipv4Range('255.255.255.255')).toEqual([4294967295, 4294967296]);
    expect(ipv4FromNum(4294967295)).toBe('255.255.255.255');
    expect(() => ipv4Range('10.0.0.256')).toThrow(RangeError);
    expect(() => ipv4Range('10.0.0.0/33')).toThrow(RangeError);
  });
});
