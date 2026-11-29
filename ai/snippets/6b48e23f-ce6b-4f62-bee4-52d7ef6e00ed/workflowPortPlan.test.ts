import { describe, expect, it } from 'vitest';
import { compileWorkflowPorts } from './workflowPortPlan';

const step = (id: string, needs: string[] = [], outputs: string[] = [], inputs: { name: string; step: string; port: string }[] = []) => ({ id, needs, outputs, inputs });
const sorted = (stages: string[][]) => stages.map((s) => [...s].sort());

describe('workflowPortPlan', () => {
  it('出力と入力の対応づけを検査したうえで、同時に実行できる手順を段ごとにまとめる', () => {
    const steps = [
      step('a', [], ['data']),
      step('b', ['a'], ['x'], [{ name: 'in', step: 'a', port: 'data' }]),
      step('c', ['a'], ['y'], [{ name: 'in', step: 'a', port: 'data' }]),
      step('d', ['b', 'c'], [], [{ name: 'p', step: 'b', port: 'x' }, { name: 'q', step: 'c', port: 'y' }]),
    ];
    expect(sorted(compileWorkflowPorts(steps))).toEqual([['a'], ['b', 'c'], ['d']]);
  });
  it('依存の深さが違えば、最も深い依存の次の段になる', () => {
    const steps = [step('a'), step('b', ['a']), step('c', ['b']), step('d', ['a', 'c'])];
    expect(sorted(compileWorkflowPorts(steps))).toEqual([['a'], ['b'], ['c'], ['d']]);
  });
  it('依存のない手順は、すべて最初の段', () => {
    expect(sorted(compileWorkflowPorts([step('x'), step('y')]))).toEqual([['x', 'y']]);
  });
  it('依存していない手順の出力や、存在しない出力の名前を入力にすると拒否する', () => {
    const a = step('a', [], ['data']);
    expect(() => compileWorkflowPorts([a, step('b', [], [], [{ name: 'in', step: 'a', port: 'data' }])])).toThrow('Invalid workflow port binding');
    expect(() => compileWorkflowPorts([a, step('b', ['a'], [], [{ name: 'in', step: 'a', port: 'nope' }])])).toThrow('Invalid workflow port binding');
  });
  it('同じ入力名の重複・不正な入力名や出力名・出力名の重複は拒否する', () => {
    const a = step('a', [], ['data']);
    const bind = (name: string) => ({ name, step: 'a', port: 'data' });
    expect(() => compileWorkflowPorts([a, step('b', ['a'], [], [bind('in'), bind('in')])])).toThrow('Invalid workflow port binding');
    expect(() => compileWorkflowPorts([a, step('b', ['a'], [], [bind('1bad')])])).toThrow('Invalid workflow port binding');
    expect(() => compileWorkflowPorts([step('a', [], ['bad name'])])).toThrow('Invalid workflow ports');
    expect(() => compileWorkflowPorts([step('a', [], ['x', 'x'])])).toThrow('Invalid workflow ports');
  });
  it('循環する依存は拒否する', () => {
    expect(() => compileWorkflowPorts([step('a', ['b']), step('b', ['a'])])).toThrow();
  });
});
