import { planWorkflowRedrive } from './workflowDeadLetterRedrive';

export function run(s: { entry: Parameters<typeof planWorkflowRedrive>[0]; operator: Parameters<typeof planWorkflowRedrive>[1] }) {
  return planWorkflowRedrive(s.entry, s.operator);
}
