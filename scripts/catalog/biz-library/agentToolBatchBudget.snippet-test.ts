import { describe, expect, it } from 'vitest';
import { planAgentToolBatch } from './agentToolBatchBudget';

const costs = [{ tool: 'search', units: 2 }, { tool: 'fetch', units: 5 }, { tool: 'free', units: 0 }];
const calls = [{ id: '1', tool: 'search' }, { id: '2', tool: 'fetch' }, { id: '3', tool: 'free' }];

describe('agentToolBatchBudget', () => {
  it('予算内なら、バッチ全体を一括で確保し、残りを返す', () => {
    expect(planAgentToolBatch(calls, costs, { calls: 10, units: 20 })).toEqual({ kind: 'reserve', calls: 3, units: 7, remaining: { calls: 7, units: 13 } });
  });
  it('上限ちょうどは確保でき、1 でも超えたらバッチ全体を保留する（一部だけ実行しない）', () => {
    expect(planAgentToolBatch(calls, costs, { calls: 3, units: 7 }).kind).toBe('reserve');
    expect(planAgentToolBatch(calls, costs, { calls: 3, units: 6 })).toEqual({ kind: 'hold', calls: 3, units: 7 });
    expect(planAgentToolBatch(calls, costs, { calls: 2, units: 100 }).kind).toBe('hold');
  });
  it('単価表にないツール・呼び出し ID の重複は拒否する', () => {
    expect(() => planAgentToolBatch([{ id: '1', tool: 'unknown' }], costs, { calls: 9, units: 9 })).toThrow(TypeError);
    expect(() => planAgentToolBatch([{ id: '1', tool: 'search' }, { id: '1', tool: 'fetch' }], costs, { calls: 9, units: 9 })).toThrow(TypeError);
  });
  it('空のバッチ・101 件以上・不正な予算・単価表の重複は拒否する', () => {
    expect(() => planAgentToolBatch([], costs, { calls: 1, units: 1 })).toThrow(TypeError);
    expect(() => planAgentToolBatch(Array.from({ length: 101 }, (_, i) => ({ id: String(i), tool: 'free' })), costs, { calls: 999, units: 999 })).toThrow(TypeError);
    expect(() => planAgentToolBatch(calls, costs, { calls: -1, units: 1 })).toThrow(TypeError);
    expect(() => planAgentToolBatch(calls, [...costs, costs[0]!], { calls: 9, units: 9 })).toThrow(TypeError);
  });
});
