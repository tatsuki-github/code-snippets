import { describe, expect, it } from 'vitest';
import { diffMcpToolContracts } from './mcpToolContractDiff';

const tool = (name: string, over: Record<string, unknown> = {}) => ({ name, description: 'desc', inputSchema: { type: 'object', properties: { x: { type: 'string' } } } as Record<string, unknown>, ...over });

describe('mcpToolContractDiff', () => {
  it('追加・削除・変更されたツールを、名前順で返す', () => {
    const r = diffMcpToolContracts([tool('b'), tool('a'), tool('keep')], [tool('keep'), tool('c'), tool('a', { description: '変更後' })]);
    expect(r).toEqual({ added: ['c'], removed: ['b'], changed: ['a'] });
  });
  it('変更がなければすべて空。説明・入力スキーマ・出力スキーマのどれが変わっても changed', () => {
    expect(diffMcpToolContracts([tool('a')], [tool('a')])).toEqual({ added: [], removed: [], changed: [] });
    expect(diffMcpToolContracts([tool('a')], [tool('a', { description: 'x' })]).changed).toEqual(['a']);
    expect(diffMcpToolContracts([tool('a')], [tool('a', { inputSchema: { type: 'object', properties: { y: {} } } })]).changed).toEqual(['a']);
    expect(diffMcpToolContracts([tool('a')], [tool('a', { outputSchema: { type: 'object' } })]).changed).toEqual(['a']);
  });
  it('スキーマの鍵の並び順が違うだけなら変更とみなさない。説明の省略は空の説明と同じ', () => {
    const a = tool('a', { inputSchema: { type: 'object', properties: { x: 1, y: 2 } } });
    const b = tool('a', { inputSchema: { properties: { y: 2, x: 1 }, type: 'object' } });
    expect(diffMcpToolContracts([a], [b]).changed).toEqual([]);
    expect(diffMcpToolContracts([tool('a', { description: undefined })], [tool('a', { description: '' })]).changed).toEqual([]);
  });
  it('名前の形式違い・重複・入力スキーマが object でない・出力スキーマが object でない・長すぎる説明は拒否する', () => {
    expect(() => diffMcpToolContracts([tool('bad name')], [])).toThrow('Invalid MCP tool contract');
    expect(() => diffMcpToolContracts([tool('a'), tool('a')], [])).toThrow(TypeError);
    expect(() => diffMcpToolContracts([tool('a', { inputSchema: { type: 'string' } })], [])).toThrow(TypeError);
    expect(() => diffMcpToolContracts([tool('a', { outputSchema: { type: 'array' } })], [])).toThrow(TypeError);
    expect(() => diffMcpToolContracts([tool('a', { description: 'x'.repeat(16_001) })], [])).toThrow(TypeError);
  });
});
