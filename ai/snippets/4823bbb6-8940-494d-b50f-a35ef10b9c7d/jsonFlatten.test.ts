import { describe, expect, it } from 'vitest';
import { explode, flatten, parsePath, toRows, unflatten, type Json } from './jsonFlatten';

describe('flatten / unflatten', () => {
  it('入れ子・配列・空の {} [] を平らにし、元に戻せる', () => {
    const v: Json = { a: { b: 1, c: [1, { d: null }] }, e: [], f: {}, g: 'x' };
    const f = flatten(v);
    expect(f).toEqual({ 'a.b': 1, 'a.c[0]': 1, 'a.c[1].d': null, e: [], f: {}, g: 'x' });
    expect(unflatten(f)).toEqual(v);
  });
  it('区切り文字・括弧・\\ を含むキーもエスケープして往復できる（ランダム 500 件）', () => {
    const keys = ['a.b', 'x[0]', 'back\\slash', '', '日本語', 'q]', '.'];
    let seed = 1;
    const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    const gen = (d: number): Json => {
      const t = r();
      if (d > 3 || t < 0.3) return [1, 'x', null, true][Math.floor(r() * 4)]!;
      if (t < 0.6) return Array.from({ length: 1 + Math.floor(r() * 3) }, () => gen(d + 1));
      return Object.fromEntries(Array.from({ length: 1 + Math.floor(r() * 3) }, () => [keys[Math.floor(r() * keys.length)]!, gen(d + 1)]));
    };
    for (let i = 0; i < 500; i++) {
      const v = { root: gen(0) };
      expect(unflatten(flatten(v)), JSON.stringify(v)).toEqual(v);
      expect(unflatten(flatten(v, { separator: '/' }), { separator: '/' })).toEqual(v);
    }
  });
  it('配列は join / json で 1 列にでき、maxDepth より深い部分は JSON 文字列', () => {
    expect(flatten({ t: ['a', 1, null] }, { arrays: 'join' })).toEqual({ t: 'a;1;' });
    expect(flatten({ t: [{ x: 1 }] }, { arrays: 'join' })).toEqual({ 't[0].x': 1 }); // オブジェクトの配列は join できない
    expect(flatten({ t: [1, 2] }, { arrays: 'json' })).toEqual({ t: '[1,2]' });
    expect(flatten({ a: { b: { c: 1 } } }, { maxDepth: 1 })).toEqual({ a: '{"b":{"c":1}}' });
    expect(() => flatten({}, { separator: '[' })).toThrow(RangeError);
  });
  it('プロトタイプ汚染のキーと壊れた添字を拒否する', () => {
    expect(() => unflatten({ '__proto__.polluted': true })).toThrow(/forbidden/);
    expect(() => unflatten({ 'a.constructor.prototype.x': 1 })).toThrow(/forbidden/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(() => parsePath('a[x]')).toThrow(SyntaxError);
    expect(parsePath('a.b[2].c\\.d')).toEqual(['a', 'b', 2, 'c.d']);
    expect(unflatten({ '[0]': 'a', '[1]': 'b' })).toEqual(['a', 'b']);
    expect(unflatten({ '': 5 })).toBe(5);
  });
});

describe('explode / toRows', () => {
  const order = { id: 1, c: { n: 'A' }, lines: [{ sku: 'x', q: 2 }, { sku: 'y', q: 1 }] };
  it('配列の要素ごとに行を分け、親の列をくり返す', () => {
    expect(explode(order, 'lines')).toEqual([
      { id: 1, 'c.n': 'A', 'lines#': 0, 'lines.sku': 'x', 'lines.q': 2 },
      { id: 1, 'c.n': 'A', 'lines#': 1, 'lines.sku': 'y', 'lines.q': 1 },
    ]);
    expect(explode({ id: 2, tags: ['a', 'b'] }, 'tags')).toEqual([{ id: 2, 'tags#': 0, tags: 'a' }, { id: 2, 'tags#': 1, tags: 'b' }]);
    expect(explode({ id: 3, lines: [] }, 'lines')).toEqual([{ id: 3, lines: null }]);
    expect(explode({ id: 4, o: { items: [1] } }, 'o.items')).toEqual([{ id: 4, o: {}, 'o.items#': 0, 'o.items': 1 }]);
    expect(order.lines).toHaveLength(2); // 元の行は変えない
  });
  it('列を初めて現れた順にそろえる', () => {
    expect(toRows([{ a: 1, b: { c: 2 } }, { d: 3, a: 4 }])).toEqual({ columns: ['a', 'b.c', 'd'], rows: [[1, 2, null], [4, null, 3]] });
  });
});
