import { describe, expect, it } from 'vitest';
import { applyJsonMergePatch, type JsonValue } from './jsonMergePatch';

describe('jsonMergePatch', () => {
  it('RFC 7396 の例: 値の置換・入れ子の更新・null での削除', () => {
    const target = { a: 'b', c: { d: 'e', f: 'g' } };
    expect(applyJsonMergePatch(target, { a: 'z', c: { f: null } })).toEqual({ a: 'z', c: { d: 'e' } });
    expect(target).toEqual({ a: 'b', c: { d: 'e', f: 'g' } });
  });
  it('配列は要素ごとではなく丸ごと置き換える', () => {
    expect(applyJsonMergePatch({ a: [1, 2, 3] }, { a: [9] })).toEqual({ a: [9] });
  });
  it('オブジェクト以外のパッチは対象全体を置き換える', () => {
    expect(applyJsonMergePatch({ a: 1 }, [1, 2])).toEqual([1, 2]);
    expect(applyJsonMergePatch({ a: 1 }, 'x')).toBe('x');
    expect(applyJsonMergePatch({ a: 1 }, null)).toBeNull();
  });
  it('対象がオブジェクトでない場所へのパッチは、null を除いて新しく作る', () => {
    expect(applyJsonMergePatch({ a: 'str' }, { a: { b: 1, c: null } })).toEqual({ a: { b: 1 } });
    expect(applyJsonMergePatch(5, { x: 1 })).toEqual({ x: 1 });
  });
  it('__proto__ という鍵でもプロトタイプ汚染を起こさない', () => {
    const patch = JSON.parse('{"__proto__":{"polluted":true}}') as JsonValue;
    const r = applyJsonMergePatch({}, patch) as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(r)).toBe(Object.prototype);
    expect(Object.hasOwn(r, '__proto__')).toBe(true);
  });
  it('深すぎるパッチ・不正な深さの指定は拒否する', () => {
    expect(() => applyJsonMergePatch({}, { a: { b: { c: 1 } } }, 1)).toThrow(RangeError);
    // 深さは値（葉）の階層まで数える: {a:{b:1}} の 1 は深さ 2
    expect(applyJsonMergePatch({}, { a: { b: 1 } }, 2)).toEqual({ a: { b: 1 } });
    expect(() => applyJsonMergePatch({}, { a: { b: 1 } }, 1)).toThrow(RangeError);
    expect(() => applyJsonMergePatch({}, {}, 501)).toThrow(RangeError);
  });
});
