import { describe, expect, it } from 'vitest';
import { scheduleAgentToolLayers } from './agentToolConflictLayers';

const call = (id: string, ...accesses: [string, 'read' | 'write'][]) => ({ id, accesses: accesses.map(([resource, mode]) => ({ resource, mode })) });

describe('agentToolConflictLayers', () => {
  it('同じ資源への読み取り同士・別々の資源は同時に実行できる（同じ層）', () => {
    expect(scheduleAgentToolLayers([call('a', ['r1', 'read']), call('b', ['r1', 'read']), call('c', ['r2', 'write'])])).toEqual([['a', 'b', 'c']]);
  });
  it('書き込みの後の読み取り・書き込みは、次の層へ送る（呼び出しの順序を守る）', () => {
    expect(scheduleAgentToolLayers([call('w1', ['r', 'write']), call('r1', ['r', 'read']), call('r2', ['r', 'read']), call('w2', ['r', 'write'])]))
      .toEqual([['w1'], ['r1', 'r2'], ['w2']]);
  });
  it('読み取りの後の書き込みは、その読み取りの後に回す', () => {
    expect(scheduleAgentToolLayers([call('r', ['x', 'read']), call('w', ['x', 'write'])])).toEqual([['r'], ['w']]);
  });
  it('複数の資源にまたがる呼び出しは、最も遅い依存に合わせる', () => {
    expect(scheduleAgentToolLayers([call('a', ['x', 'write']), call('b', ['y', 'read']), call('c', ['x', 'read'], ['y', 'write'])]))
      .toEqual([['a', 'b'], ['c']]);
  });
  it('空の入力は層なし', () => {
    expect(scheduleAgentToolLayers([])).toEqual([]);
  });
  it('ID の重複・資源なし・同じ呼び出し内の資源の重複・不正なモード・101 件以上は拒否する', () => {
    expect(() => scheduleAgentToolLayers([call('a', ['r', 'read']), call('a', ['r', 'read'])])).toThrow(TypeError);
    expect(() => scheduleAgentToolLayers([call('a')])).toThrow(TypeError);
    expect(() => scheduleAgentToolLayers([call('a', ['r', 'read'], ['r', 'write'])])).toThrow(TypeError);
    expect(() => scheduleAgentToolLayers([{ id: 'a', accesses: [{ resource: 'r', mode: 'exec' as never }] }])).toThrow(TypeError);
    expect(() => scheduleAgentToolLayers(Array.from({ length: 101 }, (_, i) => call('c' + i, ['r', 'read'])))).toThrow(RangeError);
  });
});
