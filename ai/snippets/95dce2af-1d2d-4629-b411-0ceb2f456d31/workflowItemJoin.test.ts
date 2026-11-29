import { describe, expect, it } from 'vitest';
import { joinWorkflowItems } from './workflowItemJoin';

type H = Parameters<typeof joinWorkflowItems>[1][number];
const ok = (id: string, attempt = 1, result = `r-${id}`): H => ({ id, attempt, status: 'success', result });
const st = (id: string, attempt: number, status: 'retry' | 'failure'): H => ({ id, attempt, status });

describe('joinWorkflowItems（並列に処理した項目の合流）', () => {
  it('全項目が success なら ready。結果は expected の並び順で返る', () => {
    const r = joinWorkflowItems(['a', 'b'], [ok('b'), ok('a')]);
    expect(r).toEqual({ ready: true, results: [{ id: 'a', status: 'success', result: 'r-a' }, { id: 'b', status: 'success', result: 'r-b' }] });
  });
  it('まだ結果のない項目は pending、retry 中も未完了。ready ではない', () => {
    const r = joinWorkflowItems(['a', 'b', 'c'], [ok('a'), st('b', 1, 'retry')]);
    expect(r.ready).toBe(false);
    expect(r.results.map((x) => x.status)).toEqual(['success', 'retry', 'pending']);
  });
  it('failure は終了扱い（ready になる）で、結果は付かない', () => {
    const r = joinWorkflowItems(['a', 'b'], [ok('a'), st('b', 1, 'failure')]);
    expect(r.ready).toBe(true);
    expect(r.results[1]).toEqual({ id: 'b', status: 'failure' });
  });
  it('再試行: 最新の試行（attempt が最大）が結果になる。遅れて届いた古い試行は無視', () => {
    expect(joinWorkflowItems(['a'], [st('a', 1, 'retry'), ok('a', 2)]).results[0]).toEqual({ id: 'a', status: 'success', result: 'r-a' });
    expect(joinWorkflowItems(['a'], [ok('a', 2), st('a', 1, 'retry')]).ready).toBe(true); // 順序が逆でも同じ
    expect(joinWorkflowItems(['a'], [st('a', 1, 'failure'), st('a', 2, 'retry')]).ready).toBe(false); // 最新が retry なら未完了
  });
  it('同じ試行の重複配信は同じ内容なら許し、違う内容なら TypeError', () => {
    expect(joinWorkflowItems(['a'], [ok('a'), ok('a')]).ready).toBe(true);
    expect(() => joinWorkflowItems(['a'], [ok('a', 1, 'x'), ok('a', 1, 'y')])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a'], [ok('a', 1), st('a', 1, 'failure')])).toThrow(TypeError);
  });
  it('対象外の項目・不正な attempt・success に結果がない・不正な status は TypeError', () => {
    expect(() => joinWorkflowItems(['a'], [ok('z')])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a'], [ok('a', 0)])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a'], [ok('a', 1.5)])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a'], [{ id: 'a', attempt: 1, status: 'success' }])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a'], [{ id: 'a', attempt: 1, status: 'done' as never }])).toThrow(TypeError);
  });
  it('項目の一覧が空・重複・空の id は TypeError', () => {
    expect(() => joinWorkflowItems([], [])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a', 'a'], [])).toThrow(TypeError);
    expect(() => joinWorkflowItems(['a', ''], [])).toThrow(TypeError);
  });
});
