import { describe, expect, it } from 'vitest';
import { nextWorkflowCompensation } from './workflowSagaRollback';

describe('workflowSagaRollback', () => {
  it('完了した副作用を、新しいものから逆順に 1 つずつ取り消す', () => {
    const ledger = [{ id: 'a', undo: 'cancelA' }, { id: 'b', undo: 'cancelB' }];
    expect(nextWorkflowCompensation(ledger)).toEqual({ kind: 'compensate', effect: 'b', operation: 'cancelB' });
    expect(nextWorkflowCompensation([ledger[0]!, { ...ledger[1]!, compensation: 'succeeded' }])).toEqual({ kind: 'compensate', effect: 'a', operation: 'cancelA' });
  });
  it('すべて取り消し済み・空なら done', () => {
    expect(nextWorkflowCompensation([{ id: 'a', undo: 'x', compensation: 'succeeded' }])).toEqual({ kind: 'done' });
    expect(nextWorkflowCompensation([])).toEqual({ kind: 'done' });
  });
  it('取り消し手段が無い副作用で止まり、人の確認に回す（飛ばして先へ進まない）', () => {
    expect(nextWorkflowCompensation([{ id: 'a', undo: 'x' }, { id: 'mail', undo: null }])).toEqual({ kind: 'review', effect: 'mail' });
  });
  it('取り消しの結果が不明・実行中なら、重ねて実行せず確認に回す', () => {
    expect(nextWorkflowCompensation([{ id: 'a', undo: 'x', compensation: 'unknown' }])).toEqual({ kind: 'review', effect: 'a' });
    expect(nextWorkflowCompensation([{ id: 'a', undo: 'x', compensation: 'running' }])).toEqual({ kind: 'review', effect: 'a' });
  });
  it('台帳が壊れていれば拒否する', () => {
    expect(() => nextWorkflowCompensation([{ id: 'a', undo: 'x' }, { id: 'a', undo: 'y' }])).toThrow(TypeError);
    expect(() => nextWorkflowCompensation([{ id: '', undo: 'x' }])).toThrow(TypeError);
    expect(() => nextWorkflowCompensation([{ id: 'a', undo: '' }])).toThrow(TypeError);
    expect(() => nextWorkflowCompensation([{ id: 'a', undo: 'x', compensation: 'weird' as never }])).toThrow(TypeError);
  });
});
