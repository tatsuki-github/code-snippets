import { describe, expect, it } from 'vitest';
import { scopeA2ADelegation } from './a2aDelegationScope';

const policy = (over = {}) => ({ target: 'billing', fields: ['name', 'amount', 'secret'], maxHops: 3, ...over });

describe('a2aDelegationScope', () => {
  it('許可された項目だけを委任先へ渡し、経路に委任先を追加する', () => {
    const r = scopeA2ADelegation(['planner'], { name: '山田', amount: 100, other: 'x' }, policy());
    expect(r).toEqual({ path: ['planner', 'billing'], fields: { name: '山田', amount: 100 } });
  });
  it('許可項目でも元のデータに無ければ出さない（継承プロパティは拾わない）', () => {
    expect(scopeA2ADelegation(['p'], {}, policy({ fields: ['toString', 'name'] })).fields).toEqual({});
  });
  it('null・真偽値・数値・文字列は渡せるが、オブジェクト・配列・長すぎる文字列・非有限数は拒否する', () => {
    expect(scopeA2ADelegation(['p'], { name: null, amount: true }, policy()).fields).toEqual({ name: null, amount: true });
    expect(() => scopeA2ADelegation(['p'], { name: { a: 1 } }, policy())).toThrow('Unsafe');
    expect(() => scopeA2ADelegation(['p'], { name: ['x'] }, policy())).toThrow('Unsafe');
    expect(() => scopeA2ADelegation(['p'], { name: 'x'.repeat(2001) }, policy())).toThrow('Unsafe');
    expect(() => scopeA2ADelegation(['p'], { amount: Infinity }, policy())).toThrow('Unsafe');
  });
  it('委任の連鎖: 循環（宛先がすでに経路にいる）・経路の重複・ホップ数の超過は拒否する', () => {
    expect(() => scopeA2ADelegation(['a', 'billing'], {}, policy())).toThrow('Invalid A2A delegation path');
    expect(() => scopeA2ADelegation(['a', 'a'], {}, policy())).toThrow(TypeError);
    expect(() => scopeA2ADelegation(['a', 'b', 'c', 'd'], {}, policy())).toThrow(TypeError);
    expect(scopeA2ADelegation(['a', 'b', 'c'], {}, policy()).path).toEqual(['a', 'b', 'c', 'billing']);
  });
  it('不正な方針（空の経路・項目名の形式・重複・ホップ数）は拒否する', () => {
    expect(() => scopeA2ADelegation([], {}, policy())).toThrow(TypeError);
    expect(() => scopeA2ADelegation(['a'], {}, policy({ fields: ['bad name'] }))).toThrow('Invalid A2A delegation field');
    expect(() => scopeA2ADelegation(['a'], {}, policy({ fields: ['x', 'x'] }))).toThrow('fields');
    expect(() => scopeA2ADelegation(['a'], {}, policy({ maxHops: 11 }))).toThrow(TypeError);
  });
});
