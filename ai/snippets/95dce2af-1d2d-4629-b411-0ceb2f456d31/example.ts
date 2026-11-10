import { joinWorkflowItems } from './workflowItemJoin';

export function run(s: { ids: string[]; history: Parameters<typeof joinWorkflowItems>[1] }) {
  return joinWorkflowItems(s.ids, s.history);
}
