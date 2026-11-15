import { describe, expect, it } from 'vitest';
import { PatchError, applyPatch, diffJson, escapePointerToken, getByPointer, jsonEqual, parsePointer, type Json, type PatchOp } from './jsonDiff';

const P = (doc: Json, ops: unknown[]) => applyPatch(doc, ops as PatchOp[]);

describe('RFC 6902 付録 A の例（独立した正解）', () => {
  it('A.1〜A.8, A.10, A.14, A.16', () => {
    expect(P({ foo: 'bar' }, [{ op: 'add', path: '/baz', value: 'qux' }])).toEqual({ baz: 'qux', foo: 'bar' });
    expect(P({ foo: ['bar', 'baz'] }, [{ op: 'add', path: '/foo/1', value: 'qux' }])).toEqual({ foo: ['bar', 'qux', 'baz'] });
    expect(P({ baz: 'qux', foo: 'bar' }, [{ op: 'remove', path: '/baz' }])).toEqual({ foo: 'bar' });
    expect(P({ foo: ['bar', 'qux', 'baz'] }, [{ op: 'remove', path: '/foo/1' }])).toEqual({ foo: ['bar', 'baz'] });
    expect(P({ baz: 'qux', foo: 'bar' }, [{ op: 'replace', path: '/baz', value: 'boo' }])).toEqual({ baz: 'boo', foo: 'bar' });
    expect(P({ foo: { bar: 'baz', waldo: 'fred' }, qux: { corge: 'grault' } }, [{ op: 'move', from: '/foo/waldo', path: '/qux/thud' }])).toEqual({ foo: { bar: 'baz' }, qux: { corge: 'grault', thud: 'fred' } });
    expect(P({ foo: ['all', 'grass', 'cows', 'eat'] }, [{ op: 'move', from: '/foo/1', path: '/foo/3' }])).toEqual({ foo: ['all', 'cows', 'eat', 'grass'] });
    expect(P({ baz: 'qux', foo: ['a', 2, 'c'] }, [{ op: 'test', path: '/baz', value: 'qux' }, { op: 'test', path: '/foo/1', value: 2 }])).toBeTruthy();
    expect(P({ foo: 'bar' }, [{ op: 'add', path: '/child', value: { grandchild: {} } }])).toEqual({ foo: 'bar', child: { grandchild: {} } });
    expect(P({ '/': 9, '~1': 10 }, [{ op: 'test', path: '/~01', value: 10 }])).toBeTruthy();
    expect(P({ foo: ['bar'] }, [{ op: 'add', path: '/foo/-', value: ['abc', 'def'] }])).toEqual({ foo: ['bar', ['abc', 'def']] });
    expect(P({ foo: 1 }, [{ op: 'copy', from: '/foo', path: '/bar' }])).toEqual({ foo: 1, bar: 1 });
  });
  it('A.9, A.12, A.13, A.15 と、失敗の各種', () => {
    expect(() => P({ baz: 'qux' }, [{ op: 'test', path: '/baz', value: 'bar' }])).toThrow(/test が一致/);
    expect(() => P({ foo: 'bar' }, [{ op: 'add', path: '/baz/bat', value: 'qux' }])).toThrow(/見つかりません/);
    expect(() => P({ baz: 'qux', foo: ['a', 2, 'c'] }, [{ op: 'test', path: '/baz', value: 'qux' }, { op: 'test', path: '/foo/1', value: 'c' }])).toThrow(/操作 1/);
    expect(() => P({ '/': 9, '~1': 10 }, [{ op: 'test', path: '/~01', value: '10' }])).toThrow(); // 数と文字列は別
    expect(() => P({}, [{ op: 'remove', path: '/x' }])).toThrow(PatchError);
    expect(() => P([1], [{ op: 'remove', path: '/1' }])).toThrow();
    expect(() => P([1], [{ op: 'add', path: '/2', value: 0 }])).toThrow(/位置/);
    expect(() => P([1], [{ op: 'add', path: '/01', value: 0 }])).toThrow(/位置/); // 先頭の 0 は不可
    expect(() => P([1], [{ op: 'add', path: '/-1', value: 0 }])).toThrow();
    expect(() => P({ a: 1 }, [{ op: 'remove', path: '' }])).toThrow(/全体/);
    expect(() => P({ a: { b: 1 } }, [{ op: 'move', from: '/a', path: '/a/b/c' }])).toThrow(/自分の中身/);
    expect(() => P({ a: 1 }, [{ op: 'replace', path: '/zzz', value: 1 }])).toThrow(/見つかりません/);
    expect(() => P({ a: 1 }, [{ op: 'add', path: '/a/b', value: 1 }])).toThrow();
    expect(() => P({ a: 1 }, [{ op: 'nope', path: '/a' }])).toThrow(/未知/);
    expect(() => P({ a: 1 }, [{ op: 'add', path: '/b' }])).toThrow(/value/);
    expect(() => P({ a: 1 }, [{ op: 'add', path: 5, value: 1 }])).toThrow(/path/);
    expect(() => P({ a: 1 }, [null])).toThrow(PatchError);
    expect(() => P({ a: 1 }, 'x' as never)).toThrow(/配列/);
    expect(() => P({ a: 1 }, [{ op: 'add', path: 'a', value: 1 }])).toThrow(/\//);
    expect(() => P({ a: 1 }, [{ op: 'add', path: '/a~2', value: 1 }])).toThrow(/~/);
  });
  it('パス "" は文書全体。move が同じ場所なら何もしない', () => {
    expect(P({ a: 1 }, [{ op: 'replace', path: '', value: [1] }])).toEqual([1]);
    expect(P({ a: 1 }, [{ op: 'add', path: '', value: 5 }])).toBe(5);
    expect(P({ a: 1 }, [{ op: 'move', from: '/a', path: '/a' }])).toEqual({ a: 1 });
    expect(P([1, 2, 3], [{ op: 'move', from: '/0', path: '/-' }])).toEqual([2, 3, 1]);
  });
});

describe('安全性', () => {
  it('失敗したら元の文書は変わらず、成功しても元の文書は変更されない（コピーを返す）', () => {
    const doc = { a: [1, 2], b: { c: 1 } };
    const snap = structuredClone(doc);
    expect(() => P(doc, [{ op: 'remove', path: '/a/0' }, { op: 'remove', path: '/nope' }])).toThrow();
    expect(doc).toEqual(snap);
    const out = P(doc, [{ op: 'add', path: '/a/-', value: 3 }]) as typeof doc;
    expect(doc).toEqual(snap);
    expect(out.a).toEqual([1, 2, 3]);
    const v = { x: [1] };
    const out2 = P({ list: [] }, [{ op: 'add', path: '/list/-', value: v }]) as { list: unknown[] };
    v.x.push(2); // 渡した値をあとで変えても、結果に影響しない
    expect(out2.list[0]).toEqual({ x: [1] });
  });
  it('__proto__・constructor・prototype キーでプロトタイプを汚染しない', () => {
    const out = P({}, [{ op: 'add', path: '/__proto__', value: { polluted: true } }, { op: 'add', path: '/constructor', value: 1 }]) as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(Object.keys(out)).toEqual(['__proto__', 'constructor']);
    expect(P(out as Json, [{ op: 'replace', path: '/__proto__', value: 2 }])).toBeTruthy();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    const parsed = JSON.parse('{"__proto__": {"x": 1}}') as Json;
    expect(diffJson({}, parsed)).toEqual([{ op: 'add', path: '/__proto__', value: { x: 1 } }]);
    expect(getByPointer({}, '/__proto__')).toBeUndefined();
    expect(getByPointer({}, '/constructor')).toBeUndefined();
  });
});

describe('JSON Pointer と等価', () => {
  it('エスケープの往復と、不正なポインタ', () => {
    for (const k of ['a/b', 'a~b', '~0', '~1', '/', '~', '', 'a~/b~1']) expect(parsePointer('/' + escapePointerToken(k))).toEqual([k]);
    expect(parsePointer('')).toEqual([]);
    expect(parsePointer('/')).toEqual(['']);
    expect(parsePointer('/a//b')).toEqual(['a', '', 'b']);
    expect(() => parsePointer('a')).toThrow();
    expect(getByPointer({ a: [{ b: 5 }] }, '/a/0/b')).toBe(5);
    expect(getByPointer({ a: [1] }, '/a/1')).toBeUndefined();
    expect(getByPointer({ a: [1] }, '/a/x')).toBeUndefined();
    expect(getByPointer({ a: null }, '/a/b')).toBeUndefined();
    expect(getByPointer({ a: null }, '/a')).toBeNull();
  });
  it('jsonEqual: キー順は無関係・配列順は区別・null と undefined・型の違い', () => {
    expect(jsonEqual({ a: 1, b: [1, { c: 2 }] }, { b: [1, { c: 2 }], a: 1 })).toBe(true);
    expect(jsonEqual([1, 2], [2, 1])).toBe(false);
    expect(jsonEqual({ a: null }, {})).toBe(false);
    expect(jsonEqual([], {})).toBe(false);
    expect(jsonEqual(null, {})).toBe(false);
    expect(jsonEqual(1, '1')).toBe(false);
    expect(jsonEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(jsonEqual({ a: 1, b: 2 }, { a: 1, c: 2 })).toBe(false);
  });
});

// 疑似乱数（再現できるように固定のシード）
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const randJson = (r: () => number, depth = 0): Json => {
  const t = Math.floor(r() * (depth > 3 ? 4 : 6));
  if (t === 0) return Math.floor(r() * 5);
  if (t === 1) return ['a', 'b', 'c', '', 'x/y', 'a~b'][Math.floor(r() * 6)]!;
  if (t === 2) return r() < 0.5 ? null : r() < 0.5;
  if (t === 3) return Math.floor(r() * 3) - 1.5;
  if (t === 4) return Array.from({ length: Math.floor(r() * 6) }, () => randJson(r, depth + 1));
  const o: Record<string, Json> = {};
  for (let i = Math.floor(r() * 5); i > 0; i--) o[['a', 'b', 'c', 'x/y', 'a~b', '', '__proto__'][Math.floor(r() * 7)]!] = randJson(r, depth + 1);
  return o;
};
const mutate = (v: Json, r: () => number): Json => {
  if (r() < 0.15) return randJson(r, 2);
  if (Array.isArray(v)) {
    const a = v.map((x) => (r() < 0.5 ? mutate(x, r) : x));
    if (r() < 0.4 && a.length) a.splice(Math.floor(r() * a.length), 1);
    if (r() < 0.4) a.splice(Math.floor(r() * (a.length + 1)), 0, randJson(r, 2));
    if (r() < 0.1) a.reverse();
    return a;
  }
  if (v !== null && typeof v === 'object') {
    const o: Record<string, Json> = {};
    for (const [k, x] of Object.entries(v)) if (r() > 0.2) Object.defineProperty(o, k, { value: r() < 0.5 ? mutate(x, r) : x, enumerable: true, writable: true, configurable: true });
    if (r() < 0.4) Object.defineProperty(o, ['a', 'b', 'new', 'x/y'][Math.floor(r() * 4)]!, { value: randJson(r, 2), enumerable: true, writable: true, configurable: true });
    return o;
  }
  return v;
};

describe('diffJson（ランダムな文書で、適用すると必ず b になる）', () => {
  for (const arrays of ['lcs', 'index'] as const) {
    it(`arrays: ${arrays} — 3000 組`, () => {
      const r = rng(arrays === 'lcs' ? 1 : 2);
      for (let n = 0; n < 3000; n++) {
        const a = randJson(r);
        const b = r() < 0.2 ? randJson(r) : mutate(a, r);
        const ops = diffJson(a, b, { arrays });
        const out = applyPatch(a, ops);
        if (!jsonEqual(out, b)) throw new Error(`不一致 #${n}\na=${JSON.stringify(a)}\nb=${JSON.stringify(b)}\nops=${JSON.stringify(ops)}\nout=${JSON.stringify(out)}`);
        if (jsonEqual(a, b)) expect(ops).toEqual([]);
        for (const op of ops) expect(['add', 'remove', 'replace']).toContain(op.op);
      }
    });
  }
  it('同じ文書なら空。配列の先頭への挿入は 1 件の add（lcs）。index 方式は全部ずれて多くなる', () => {
    expect(diffJson({ a: [1, 2] }, { a: [1, 2] })).toEqual([]);
    expect(diffJson([1, 2, 3], [0, 1, 2, 3])).toEqual([{ op: 'add', path: '/0', value: 0 }]);
    expect(diffJson([1, 2, 3], [1, 3])).toEqual([{ op: 'remove', path: '/1' }]);
    expect(diffJson([{ id: 1 }, { id: 2 }], [{ id: 2 }])).toEqual([{ op: 'remove', path: '/0' }]);
    expect(diffJson([1, 2, 3], [0, 1, 2, 3], { arrays: 'index' }).length).toBeGreaterThan(1);
    expect(diffJson({ a: 1 }, { a: 2 })).toEqual([{ op: 'replace', path: '/a', value: 2 }]);
    expect(diffJson(1, 2)).toEqual([{ op: 'replace', path: '', value: 2 }]);
    expect(diffJson({ 'a/b': 1, 'c~d': 1 }, { 'a/b': 2, 'c~d': 2 })).toEqual([{ op: 'replace', path: '/a~1b', value: 2 }, { op: 'replace', path: '/c~0d', value: 2 }]);
  });
  it('巨大な配列は LCS を使わず（上限）、時間内に終わって正しい', () => {
    const a = Array.from({ length: 5000 }, (_, i) => i);
    const b = a.filter((x) => x % 7 !== 0);
    const t = Date.now();
    const ops = diffJson(a, b, { maxLcsCells: 1000 });
    expect(Date.now() - t).toBeLessThan(2000);
    expect(jsonEqual(applyPatch(a, ops), b)).toBe(true);
  });
});
