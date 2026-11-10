import { planWorkflowHttpRetry } from './workflowDeadlineRetry';

export function run(s: { header: string; attempt: number }) {
  return planWorkflowHttpRetry(429, s.header, s.attempt, 1000, { maxAttempts: 3, baseMs: 300, maxDelayMs: 500, deadline: 10_000 });
}
