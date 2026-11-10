import { chooseWorkflowBranch } from './workflowExclusiveSwitch';

export function run(s: { data: unknown; cases: Parameters<typeof chooseWorkflowBranch>[1] }) {
  return chooseWorkflowBranch(s.data, s.cases, 'review');
}
