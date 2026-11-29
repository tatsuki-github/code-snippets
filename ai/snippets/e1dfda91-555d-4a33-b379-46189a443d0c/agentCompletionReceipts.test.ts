import { describe, expect, it } from 'vitest';
import { gateAgentCompletion } from './agentCompletionReceipts';

const expected = [{ id: 'mail', digest: 'd1' }, { id: 'crm', digest: 'd2' }];
const r = (id: string, digest: string, status: 'confirmed' | 'failed' | 'unknown' = 'confirmed', over = {}) => ({ id, digest, run: 'run1', tenant: 't1', status, ...over });

describe('agentCompletionReceipts', () => {
  it('必要な副作用がすべて confirmed なら完了', () => {
    expect(gateAgentCompletion('run1', 't1', expected, [r('mail', 'd1'), r('crm', 'd2')])).toEqual({ complete: true, missing: [] });
  });
  it('未着・failed・unknown は未完了として列挙する', () => {
    expect(gateAgentCompletion('run1', 't1', expected, [r('mail', 'd1', 'unknown')])).toEqual({ complete: false, missing: ['mail', 'crm'] });
    expect(gateAgentCompletion('run1', 't1', expected, [r('mail', 'd1'), r('crm', 'd2', 'failed')]).missing).toEqual(['crm']);
  });
  it('別の実行・別テナントの受領は無視する', () => {
    expect(gateAgentCompletion('run1', 't1', expected, [r('mail', 'd1', 'confirmed', { run: 'run2' }), r('crm', 'd2', 'confirmed', { tenant: 't2' })]).missing).toEqual(['mail', 'crm']);
  });
  it('内容（digest）が違う・計画にない・同じ ID で状態が食い違う受領は拒否する', () => {
    expect(() => gateAgentCompletion('run1', 't1', expected, [r('mail', 'other')])).toThrow(TypeError);
    expect(() => gateAgentCompletion('run1', 't1', expected, [r('extra', 'd')])).toThrow(TypeError);
    expect(() => gateAgentCompletion('run1', 't1', expected, [r('mail', 'd1', 'confirmed'), r('mail', 'd1', 'failed')])).toThrow(TypeError);
  });
  it('同じ状態の重複受領は許容し、計画の誤り（空・ID 重複）は拒否する', () => {
    expect(gateAgentCompletion('run1', 't1', expected, [r('mail', 'd1'), r('mail', 'd1'), r('crm', 'd2')]).complete).toBe(true);
    expect(() => gateAgentCompletion('run1', 't1', [], [])).toThrow(TypeError);
    expect(() => gateAgentCompletion('run1', 't1', [expected[0]!, expected[0]!], [])).toThrow(TypeError);
  });
});
