import { describe, expect, it } from 'vitest';
import { applyA2ATaskUpdate, type TaskUpdate } from './a2aTaskLifecycle';

const u = (seq: number, state: TaskUpdate['state'], over = {}): TaskUpdate => ({ id: 't1', context: 'c1', state, seq, ...over });

describe('a2aTaskLifecycle', () => {
  it('最初の更新は seq=1 でなければならない', () => {
    expect(applyA2ATaskUpdate(null, u(1, 'submitted'))).toEqual(u(1, 'submitted'));
    expect(() => applyA2ATaskUpdate(null, u(2, 'working'))).toThrow('Missing first');
  });
  it('seq が 1 ずつ進む更新を適用する', () => {
    const s1 = applyA2ATaskUpdate(null, u(1, 'submitted'));
    const s2 = applyA2ATaskUpdate(s1, u(2, 'working'));
    const s3 = applyA2ATaskUpdate(s2, u(3, 'input-required'));
    expect(applyA2ATaskUpdate(s3, u(4, 'working')).state).toBe('working');
  });
  it('同じ seq・同じ状態の再送は冪等（現在の状態をそのまま返す）', () => {
    const cur = u(2, 'working');
    expect(applyA2ATaskUpdate(cur, u(2, 'working'))).toBe(cur);
  });
  it('飛び・巻き戻し・同じ seq で別の状態は拒否する', () => {
    const cur = u(2, 'working');
    expect(() => applyA2ATaskUpdate(cur, u(4, 'completed'))).toThrow('Invalid A2A task transition');
    expect(() => applyA2ATaskUpdate(cur, u(1, 'working'))).toThrow('Invalid A2A task transition');
    expect(() => applyA2ATaskUpdate(cur, u(2, 'failed'))).toThrow('Invalid A2A task transition');
  });
  it('終了状態からは遷移できない。submitted へは戻れず、rejected は submitted からだけ', () => {
    for (const t of ['completed', 'failed', 'canceled', 'rejected'] as const)
      expect(() => applyA2ATaskUpdate(u(3, t), u(4, 'working')), t).toThrow('Invalid A2A task transition');
    expect(() => applyA2ATaskUpdate(u(2, 'working'), u(3, 'submitted'))).toThrow();
    expect(() => applyA2ATaskUpdate(u(2, 'working'), u(3, 'rejected'))).toThrow();
    expect(applyA2ATaskUpdate(u(1, 'submitted'), u(2, 'rejected')).state).toBe('rejected');
  });
  it('別のタスク・文脈、未知の状態は拒否する', () => {
    expect(() => applyA2ATaskUpdate(u(1, 'submitted'), u(2, 'working', { id: 't2' }))).toThrow('Mismatched');
    expect(() => applyA2ATaskUpdate(u(1, 'submitted'), u(2, 'working', { context: 'c2' }))).toThrow('Mismatched');
    expect(() => applyA2ATaskUpdate(null, u(1, 'paused' as never))).toThrow('Invalid A2A task update');
  });
});
