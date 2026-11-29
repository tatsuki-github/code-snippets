import { describe, expect, it } from 'vitest';
import { decideWorkflowApproval } from './workflowApprovalQuorum';

const policy = { requester: 'req', digest: 'd1', deadline: 1000, required: { manager: 1, finance: 1 } };
const approvers = [{ id: 'm1', role: 'manager' }, { id: 'm2', role: 'manager' }, { id: 'f1', role: 'finance' }, { id: 'req', role: 'manager' }];
const vote = (actor: string, decision: 'approve' | 'reject' = 'approve', at = 10, digest = 'd1') => ({ actor, digest, decision, at });

describe('workflowApprovalQuorum', () => {
  it('必要な役割ごとの承認数がそろえば approved', () => {
    expect(decideWorkflowApproval(policy, approvers, [vote('m1'), vote('f1')], 100)).toEqual({ state: 'approved', missing: [] });
  });
  it('足りない役割を示して waiting', () => {
    expect(decideWorkflowApproval(policy, approvers, [vote('m1')], 100)).toEqual({ state: 'waiting', missing: ['finance'] });
  });
  it('1 人でも却下したら rejected（承認がそろっていても）', () => {
    expect(decideWorkflowApproval(policy, approvers, [vote('m1'), vote('f1'), vote('m2', 'reject')], 100).state).toBe('rejected');
  });
  it('申請者本人の票は認めない（自己承認の禁止）。承認者でない人の票・未来の時刻の票も拒否する', () => {
    expect(() => decideWorkflowApproval(policy, approvers, [vote('req')], 100)).toThrow('Unauthorized');
    expect(() => decideWorkflowApproval(policy, approvers, [vote('stranger')], 100)).toThrow('Unauthorized');
    expect(() => decideWorkflowApproval(policy, approvers, [vote('m1', 'approve', 200)], 100)).toThrow('Unauthorized');
  });
  it('申請内容（digest）が違う票は無視する（内容を差し替えた後の古い承認を使わない）', () => {
    expect(decideWorkflowApproval(policy, approvers, [vote('m1', 'approve', 10, 'old'), vote('f1')], 100)).toEqual({ state: 'waiting', missing: ['manager'] });
  });
  it('期限以降の票は数えず、期限を過ぎて不足なら expired', () => {
    expect(decideWorkflowApproval(policy, approvers, [vote('m1', 'approve', 1500)], 2000)).toEqual({ state: 'expired', missing: ['manager', 'finance'] });
    expect(decideWorkflowApproval(policy, approvers, [vote('m1'), vote('f1')], 2000).state).toBe('approved');
  });
  it('同じ人の同じ票の重複は 1 票、食い違う票は拒否する。1 人で複数人分にならない', () => {
    const two = { ...policy, required: { manager: 2 } };
    expect(decideWorkflowApproval(two, approvers, [vote('m1'), vote('m1')], 100)).toEqual({ state: 'waiting', missing: ['manager'] });
    expect(decideWorkflowApproval(two, approvers, [vote('m1'), vote('m2')], 100).state).toBe('approved');
    expect(() => decideWorkflowApproval(policy, approvers, [vote('m1'), vote('m1', 'reject')], 100)).toThrow('Conflicting');
  });
  it('承認者の重複・不正な方針は拒否する', () => {
    expect(() => decideWorkflowApproval(policy, [approvers[0]!, approvers[0]!], [], 100)).toThrow('Duplicate');
    expect(() => decideWorkflowApproval({ ...policy, required: {} }, approvers, [], 100)).toThrow(TypeError);
    expect(() => decideWorkflowApproval({ ...policy, required: { manager: 0 } }, approvers, [], 100)).toThrow(TypeError);
  });
});
