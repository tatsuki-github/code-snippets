import { planWorkflowCronCatchup } from './workflowCronCatchup';

export function run(s: { cron: string; after: number; through: number; limit: number }) {
  return planWorkflowCronCatchup('daily-bot', s.cron, s.after, s.through, s.limit);
}
