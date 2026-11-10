import { clarifyAssistantTask } from './assistantClarificationSlots';

export function run(s: { fields: Parameters<typeof clarifyAssistantTask>[0]; candidates: Parameters<typeof clarifyAssistantTask>[1] }) {
  return clarifyAssistantTask(s.fields, s.candidates);
}
