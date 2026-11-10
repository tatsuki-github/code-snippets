import { evaluateWorkflowRecordChange } from './workflowRecordTrigger';

export function run(s: { old: Parameters<typeof evaluateWorkflowRecordChange>[0]; next: Parameters<typeof evaluateWorkflowRecordChange>[1]; fields: string[] }) {
  return evaluateWorkflowRecordChange(s.old, s.next, s.fields);
}
