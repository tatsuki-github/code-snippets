import { settleWorkflowSignal } from './workflowSignalDeadline';

export function run(s: { events: Parameters<typeof settleWorkflowSignal>[1]; watermark: number }) {
  return settleWorkflowSignal({ id: 'wait', correlation: 'run-1', openedAt: 10, deadline: 50 }, s.events, s.watermark);
}
