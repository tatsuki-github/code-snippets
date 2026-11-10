import { applyA2ATaskUpdate, type TaskUpdate } from './a2aTaskLifecycle';

export function run(s: { updates: TaskUpdate[] }) {
  return s.updates.reduce<TaskUpdate | null>(applyA2ATaskUpdate, null);
}
