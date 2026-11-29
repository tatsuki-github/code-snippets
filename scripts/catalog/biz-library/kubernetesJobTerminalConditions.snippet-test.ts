import { describe, expect, it } from 'vitest';
import { classifyKubernetesJob } from './kubernetesJobTerminalConditions';

type C = Parameters<typeof classifyKubernetesJob>[0][number];
const c = (type: string, status: C['status'] = 'True', reason?: string): C => ({ type, status, ...(reason ? { reason } : {}) });

describe('classifyKubernetesJob（Job の状態を、結果を回収してよいかまで含めて判定）', () => {
  it('Complete かつ実行中の Pod がなければ succeeded で、出力を回収してよい', () => {
    expect(classifyKubernetesJob([c('Complete')], 0)).toEqual({ state: 'succeeded', collect: true });
  });
  it('Failed かつ実行中の Pod がなければ failed（理由つき。理由がなければ null）。出力は回収しない', () => {
    expect(classifyKubernetesJob([c('Failed', 'True', 'BackoffLimitExceeded')], 0)).toEqual({ state: 'failed', collect: false, reason: 'BackoffLimitExceeded' });
    expect(classifyKubernetesJob([c('Failed')], 0)).toEqual({ state: 'failed', collect: false, reason: null });
  });
  it('まだ Pod が動いている間は、Complete・Failed でも回収しない（draining か pending）', () => {
    expect(classifyKubernetesJob([c('Complete')], 1)).toEqual({ state: 'pending', collect: false });
    expect(classifyKubernetesJob([c('FailureTarget'), c('Failed')], 2)).toEqual({ state: 'draining', collect: false });
  });
  it('終了条件がまだ付いていない: 何も無ければ pending。成功条件・失敗の前兆（SuccessCriteriaMet・FailureTarget）があれば draining（後始末中）', () => {
    expect(classifyKubernetesJob([], 0)).toEqual({ state: 'pending', collect: false });
    expect(classifyKubernetesJob([c('Suspended')], 1)).toEqual({ state: 'pending', collect: false });
    expect(classifyKubernetesJob([c('SuccessCriteriaMet')], 1)).toEqual({ state: 'draining', collect: false });
    expect(classifyKubernetesJob([c('FailureTarget')], 0)).toEqual({ state: 'draining', collect: false });
  });
  it('status が True でない条件は無視する（False・Unknown の Complete は完了ではない）', () => {
    expect(classifyKubernetesJob([c('Complete', 'False')], 0)).toEqual({ state: 'pending', collect: false });
    expect(classifyKubernetesJob([c('Complete', 'Unknown'), c('Failed', 'True', 'X')], 0)).toMatchObject({ state: 'failed' });
  });
  it('Complete と Failed が同時に True なら矛盾として Error（成功と失敗を取り違えない）', () => {
    expect(() => classifyKubernetesJob([c('Complete'), c('Failed')], 0)).toThrow('Conflicting');
  });
  it('不正な status・active（負・非整数）は Error', () => {
    expect(() => classifyKubernetesJob([{ type: 'Complete', status: 'Maybe' as never }], 0)).toThrow();
    expect(() => classifyKubernetesJob([], -1)).toThrow();
    expect(() => classifyKubernetesJob([], 1.5)).toThrow();
  });
});
