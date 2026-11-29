import { describe, expect, it } from 'vitest';
import { planWorkflowRedrive } from './workflowDeadLetterRedrive';

const entry = (over = {}) => ({ tenant: 't1', id: 'dl1', revision: 2, redrives: 0, reason: 'timeout', payloadRef: 'blob/1', ...over });
const op = (over = {}) => ({ tenant: 't1', revision: 2, maxRedrives: 3, retryableReasons: ['timeout', 'rate_limited'], ...over });

describe('workflowDeadLetterRedrive', () => {
  it('再実行できる理由・回数内なら、次の再実行の識別子つきで ready', () => {
    expect(planWorkflowRedrive(entry(), op())).toEqual({ state: 'ready', replay: '["t1","dl1",1]', payloadRef: 'blob/1', nextRedrive: 1 });
    expect(planWorkflowRedrive(entry({ redrives: 2 }), op())).toMatchObject({ state: 'ready', nextRedrive: 3, replay: '["t1","dl1",3]' });
  });
  it('再実行の上限に達したら blocked（exhausted）', () => {
    expect(planWorkflowRedrive(entry({ redrives: 3 }), op())).toEqual({ state: 'blocked', reason: 'exhausted' });
  });
  it('再実行してよい理由でなければ、人の対応に回す', () => {
    expect(planWorkflowRedrive(entry({ reason: 'validation_error' }), op())).toEqual({ state: 'blocked', reason: 'manual_resolution' });
  });
  it('上限到達は理由の判定より先に評価する', () => {
    expect(planWorkflowRedrive(entry({ redrives: 3, reason: 'validation_error' }), op()).reason).toBe('exhausted');
  });
  it('別テナント・版の不一致（古い画面からの操作）は拒否する', () => {
    expect(() => planWorkflowRedrive(entry({ tenant: 't2' }), op())).toThrow('mismatch');
    expect(() => planWorkflowRedrive(entry({ revision: 1 }), op())).toThrow('mismatch');
  });
  it('壊れた記録は拒否する', () => {
    expect(() => planWorkflowRedrive(entry({ redrives: -1 }), op())).toThrow('Invalid');
    expect(() => planWorkflowRedrive(entry({ payloadRef: '' }), op())).toThrow('Invalid');
    expect(() => planWorkflowRedrive(entry(), op({ maxRedrives: 1.5 }))).toThrow('Invalid');
  });
});
