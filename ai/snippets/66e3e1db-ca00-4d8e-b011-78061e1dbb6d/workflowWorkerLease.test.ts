import { describe, expect, it } from 'vitest';
import { claimWorkflowLease, requireCurrentWorkflowLease } from './workflowWorkerLease';

describe('workflowWorkerLease', () => {
  it('誰も持っていなければ取得し、フェンス番号は 1 から', () => {
    expect(claimWorkflowLease(null, { worker: 'w1', now: 1000, ttl: 500 })).toEqual({ kind: 'claimed', lease: { worker: 'w1', fence: 1, expiresAt: 1500 } });
  });
  it('有効期間中は、本人なら held、他人なら busy（取得しない）', () => {
    const cur = { worker: 'w1', fence: 4, expiresAt: 2000 };
    expect(claimWorkflowLease(cur, { worker: 'w1', now: 1999, ttl: 500 })).toEqual({ kind: 'held', lease: cur });
    expect(claimWorkflowLease(cur, { worker: 'w2', now: 1999, ttl: 500 })).toEqual({ kind: 'busy', lease: cur });
  });
  it('期限が来たら（ちょうどを含む）誰でも取得でき、フェンス番号が進む', () => {
    const cur = { worker: 'w1', fence: 4, expiresAt: 2000 };
    expect(claimWorkflowLease(cur, { worker: 'w2', now: 2000, ttl: 100 })).toEqual({ kind: 'claimed', lease: { worker: 'w2', fence: 5, expiresAt: 2100 } });
  });
  it('現在のリースを持つ作業者・フェンス・期限内のときだけ書き込みを許す', () => {
    const cur = { worker: 'w2', fence: 5, expiresAt: 2100 };
    expect(() => requireCurrentWorkflowLease(cur, 'w2', 5, 2099)).not.toThrow();
    expect(() => requireCurrentWorkflowLease(cur, 'w1', 4, 2099)).toThrow('Stale');
    expect(() => requireCurrentWorkflowLease(cur, 'w2', 4, 2099)).toThrow('Stale');
    expect(() => requireCurrentWorkflowLease(cur, 'w2', 5, 2100)).toThrow('Stale');
  });
  it('不正な申請・壊れた保存値は拒否する', () => {
    expect(() => claimWorkflowLease(null, { worker: '', now: 0, ttl: 1 })).toThrow(TypeError);
    expect(() => claimWorkflowLease(null, { worker: 'w', now: 0, ttl: 900_001 })).toThrow(TypeError);
    expect(() => claimWorkflowLease(null, { worker: 'w', now: 0, ttl: 0 })).toThrow(TypeError);
    expect(() => claimWorkflowLease({ worker: 'w', fence: 0, expiresAt: 1 }, { worker: 'w', now: 5, ttl: 1 })).toThrow(TypeError);
  });
});
