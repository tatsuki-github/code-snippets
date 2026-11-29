import { describe, expect, it } from 'vitest';
import { planWorkflowHttpRetry } from './workflowDeadlineRetry';

const policy = { maxAttempts: 4, baseMs: 1000, maxDelayMs: 8000, deadline: 100_000 };

describe('workflowDeadlineRetry', () => {
  it('再試行できる状態コードは指数バックオフで再試行時刻を返す', () => {
    expect(planWorkflowHttpRetry(503, null, 1, 10_000, policy)).toEqual({ kind: 'retry', at: 11_000 });
    expect(planWorkflowHttpRetry(503, null, 2, 10_000, policy)).toEqual({ kind: 'retry', at: 12_000 });
    expect(planWorkflowHttpRetry(429, null, 3, 10_000, policy)).toEqual({ kind: 'retry', at: 14_000 });
  });
  it('待ち時間は maxDelayMs で頭打ち', () => {
    expect(planWorkflowHttpRetry(503, null, 3, 0, { ...policy, maxAttempts: 10, baseMs: 5000 })).toEqual({ kind: 'retry', at: 8000 });
  });
  it('Retry-After（秒・HTTP 日付）が長ければそちらに従う', () => {
    expect(planWorkflowHttpRetry(429, '30', 1, 10_000, policy)).toEqual({ kind: 'retry', at: 40_000 });
    const now = Date.parse('Wed, 21 Oct 2026 07:28:00 GMT');
    expect(planWorkflowHttpRetry(503, 'Wed, 21 Oct 2026 07:28:20 GMT', 1, now, { ...policy, deadline: now + 60_000 })).toEqual({ kind: 'retry', at: now + 20_000 });
  });
  it('締め切りを超える・試行上限・再試行不可の状態コードは止める', () => {
    expect(planWorkflowHttpRetry(429, '120', 1, 10_000, policy)).toEqual({ kind: 'stop', reason: 'deadline' });
    expect(planWorkflowHttpRetry(503, null, 4, 0, policy)).toEqual({ kind: 'stop', reason: 'not-retryable' });
    expect(planWorkflowHttpRetry(400, null, 1, 0, policy)).toEqual({ kind: 'stop', reason: 'not-retryable' });
  });
  it('壊れた Retry-After は無視し、不正な設定は拒否する', () => {
    expect(planWorkflowHttpRetry(503, 'soon', 1, 0, policy)).toEqual({ kind: 'retry', at: 1000 });
    expect(() => planWorkflowHttpRetry(503, null, 0, 0, policy)).toThrow(TypeError);
    expect(() => planWorkflowHttpRetry(503, null, 1, 0, { ...policy, maxDelayMs: 10 })).toThrow(TypeError);
  });
});
