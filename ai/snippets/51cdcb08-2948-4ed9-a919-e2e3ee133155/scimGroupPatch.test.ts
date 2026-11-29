import { describe, expect, it } from 'vitest';
import { planScimGroupPatch } from './scimGroupPatch';

const SCHEMA = ['urn:ietf:params:scim:api:messages:2.0:PatchOp'];

describe('scimGroupPatch', () => {
  it('現在と希望の差分から、必要な削除と追加だけを作る', () => {
    expect(planScimGroupPatch(['a', 'b'], ['b', 'c'])).toEqual({
      schemas: SCHEMA,
      Operations: [{ op: 'remove', path: 'members[value eq "a"]' }, { op: 'add', path: 'members', value: [{ value: 'c' }] }],
    });
  });
  it('追加は 1 つの操作にまとめ、変更が無ければ null（PATCH を送らない）', () => {
    expect(planScimGroupPatch([], ['x', 'y'])!.Operations).toEqual([{ op: 'add', path: 'members', value: [{ value: 'x' }, { value: 'y' }] }]);
    expect(planScimGroupPatch(['a', 'b'], ['b', 'a'])).toBeNull();
    expect(planScimGroupPatch([], [])).toBeNull();
  });
  it('削除のみ、重複した ID は 1 つとして扱う', () => {
    expect(planScimGroupPatch(['a', 'a', 'b'], ['b', 'b'])!.Operations).toEqual([{ op: 'remove', path: 'members[value eq "a"]' }]);
  });
  it('フィルター式に入る ID は引用符をエスケープする（式の注入を防ぐ）', () => {
    const op = planScimGroupPatch(['x" or value pr or value eq "y'], [])!.Operations[0]!;
    expect(op).toEqual({ op: 'remove', path: 'members[value eq "x\\" or value pr or value eq \\"y"]' });
  });
  it('空・空白だけ・文字列でない ID、配列でない入力は拒否する', () => {
    expect(() => planScimGroupPatch([''], [])).toThrow(TypeError);
    expect(() => planScimGroupPatch([], ['  '])).toThrow(TypeError);
    expect(() => planScimGroupPatch([1 as never], [])).toThrow(TypeError);
    expect(() => planScimGroupPatch('a' as never, [])).toThrow(TypeError);
  });
});
