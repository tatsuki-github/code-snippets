import { describe, expect, it } from 'vitest';
import { evaluateWorkflowRecordChange } from './workflowRecordTrigger';

const before = { id: 'rec1', revision: 4, values: { status: 'open', amount: 100, note: null } };
const after = (values: Record<string, string | number | boolean | null>, revision = 5) => ({ id: 'rec1', revision, values });

describe('workflowRecordTrigger', () => {
  it('監視項目が変わったときだけ起動し、版つきの重複排除キーを返す', () => {
    const r = evaluateWorkflowRecordChange(before, after({ ...before.values, status: 'closed' }), ['status', 'amount']);
    expect(r).toEqual({ changed: ['status'], trigger: true, key: '["rec1",5]' });
  });
  it('監視項目以外の変更では起動しない', () => {
    expect(evaluateWorkflowRecordChange(before, after({ ...before.values, note: 'x' }), ['status']).trigger).toBe(false);
  });
  it('項目の追加・削除と null への変更を区別する', () => {
    expect(evaluateWorkflowRecordChange(before, after({ status: 'open', amount: 100 }), ['note']).changed).toEqual(['note']);
    expect(evaluateWorkflowRecordChange({ ...before, values: {} }, after({ note: null }), ['note']).changed).toEqual(['note']);
  });
  it('版が連続していない・別レコード・項目指定の誤りは拒否する', () => {
    expect(() => evaluateWorkflowRecordChange(before, after({}, 6), ['status'])).toThrow(TypeError);
    expect(() => evaluateWorkflowRecordChange(before, { ...after({}), id: 'rec2' }, ['status'])).toThrow(TypeError);
    expect(() => evaluateWorkflowRecordChange(before, after({}), [])).toThrow(TypeError);
    expect(() => evaluateWorkflowRecordChange(before, after({}), ['a', 'a'])).toThrow(TypeError);
  });
});
