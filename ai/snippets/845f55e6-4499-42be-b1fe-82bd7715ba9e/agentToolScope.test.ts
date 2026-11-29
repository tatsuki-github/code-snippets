import { describe, expect, it } from 'vitest';
import { selectAgentToolScope } from './agentToolScope';

const catalog = [
  { name: 'search', roles: ['agent', 'admin'], scopes: ['kb:read'], effect: 'read' as const },
  { name: 'refund', roles: ['admin'], scopes: ['pay:write', 'kb:read'], effect: 'write' as const },
  { name: 'note', roles: ['agent'], scopes: [], effect: 'write' as const },
];
const actor = (role: string, scopes: string[], allowWrites = false) => ({ role, scopes: new Set(scopes), allowWrites });

describe('agentToolScope', () => {
  it('役割とスコープを満たす読み取りツールだけを出す', () => {
    expect(selectAgentToolScope(catalog, actor('agent', ['kb:read']))).toEqual([{ name: 'search', approval: false }]);
  });
  it('書き込みツールは書き込み許可があるときだけ、承認つきで出す', () => {
    expect(selectAgentToolScope(catalog, actor('agent', [], true))).toEqual([{ name: 'note', approval: true }]);
    expect(selectAgentToolScope(catalog, actor('admin', ['kb:read', 'pay:write'], true)).map((t) => t.name)).toEqual(['search', 'refund']);
  });
  it('スコープが 1 つでも足りなければ出さない', () => {
    expect(selectAgentToolScope(catalog, actor('admin', ['pay:write'], true))).toEqual([]);
  });
  it('名前の重複・不正な定義は拒否する', () => {
    expect(() => selectAgentToolScope([catalog[0]!, catalog[0]!], actor('agent', ['kb:read']))).toThrow(TypeError);
    expect(() => selectAgentToolScope([{ ...catalog[0]!, name: 'bad name' }], actor('agent', []))).toThrow(TypeError);
    expect(() => selectAgentToolScope([{ ...catalog[0]!, roles: [] }], actor('agent', []))).toThrow(TypeError);
  });
});
