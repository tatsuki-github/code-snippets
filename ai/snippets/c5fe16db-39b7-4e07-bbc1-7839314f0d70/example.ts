import { nextWorkflowCompensation } from './workflowSagaRollback';

export function run(s: { completed: Parameters<typeof nextWorkflowCompensation>[0] }) {
  return nextWorkflowCompensation(s.completed);
}
