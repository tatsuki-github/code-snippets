import { compileWorkflowPorts } from './workflowPortPlan';

export function run(s: { steps: Parameters<typeof compileWorkflowPorts>[0] }) {
  return compileWorkflowPorts(s.steps);
}
