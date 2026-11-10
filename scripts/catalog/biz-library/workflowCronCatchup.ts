import { nextRun, parseCron } from './cron';

export function planWorkflowCronCatchup(workflow: string, expression: string, afterMs: number, throughMs: number, limit = 20) {
  if (!workflow || !Number.isSafeInteger(afterMs) || !Number.isSafeInteger(throughMs) || throughMs < afterMs ||
      !Number.isInteger(limit) || limit < 1 || limit > 100 || !Number.isFinite(new Date(throughMs).getTime())) {
    throw new RangeError('Invalid workflow schedule window');
  }
  const cron = parseCron(expression);
  const jobs: { scheduledAt: number; key: string }[] = [];
  let next = nextRun(cron, new Date(afterMs), { utc: true });
  while (next && next.getTime() <= throughMs && jobs.length < limit) {
    const scheduledAt = next.getTime();
    jobs.push({ scheduledAt, key: JSON.stringify([workflow, scheduledAt]) });
    next = nextRun(cron, next, { utc: true });
  }
  return { jobs, truncated: next !== null && next.getTime() <= throughMs, checkpoint: jobs.at(-1)?.scheduledAt ?? afterMs };
}
