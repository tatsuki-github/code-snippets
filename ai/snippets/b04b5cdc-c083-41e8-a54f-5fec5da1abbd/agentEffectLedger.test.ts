import { describe, expect, it } from 'vitest';
import { transitionAgentEffect } from './agentEffectLedger';

const claim = { kind: 'claim' as const, digest: 'd1', lease: 'L1' };

describe('agentEffectLedger', () => {
  it('初回の claim は実行を許可し、running を記録する', () => {
    expect(transitionAgentEffect(null, claim)).toEqual({ decision: 'execute', state: { digest: 'd1', lease: 'L1', status: 'running' } });
  });
  it('実行中・結果不明の記録への claim は待機、成功済みは再利用', () => {
    const base = { digest: 'd1', lease: 'L1' };
    expect(transitionAgentEffect({ ...base, status: 'running' }, { ...claim, lease: 'L2' }).decision).toBe('hold');
    expect(transitionAgentEffect({ ...base, status: 'unknown' }, claim).decision).toBe('hold');
    expect(transitionAgentEffect({ ...base, status: 'succeeded' }, claim).decision).toBe('reuse');
  });
  it('lease を持つ側だけが完了・不確定に遷移できる', () => {
    const running = { digest: 'd1', lease: 'L1', status: 'running' as const };
    expect(transitionAgentEffect(running, { kind: 'complete', digest: 'd1', lease: 'L1' }).state.status).toBe('succeeded');
    expect(transitionAgentEffect(running, { kind: 'uncertain', digest: 'd1', lease: 'L1' }).state.status).toBe('unknown');
    expect(() => transitionAgentEffect(running, { kind: 'complete', digest: 'd1', lease: 'L2' })).toThrow('Stale');
    expect(() => transitionAgentEffect(null, { kind: 'complete', digest: 'd1', lease: 'L1' })).toThrow('Stale');
    expect(() => transitionAgentEffect({ ...running, status: 'succeeded' }, { kind: 'complete', digest: 'd1', lease: 'L1' })).toThrow('Stale');
  });
  it('同じ識別子で引数が違う再実行は拒否する', () => {
    expect(() => transitionAgentEffect({ digest: 'd1', lease: 'L1', status: 'running' }, { ...claim, digest: 'd2' })).toThrow('Conflicting');
    expect(() => transitionAgentEffect(null, { ...claim, lease: '' })).toThrow(TypeError);
  });
});
