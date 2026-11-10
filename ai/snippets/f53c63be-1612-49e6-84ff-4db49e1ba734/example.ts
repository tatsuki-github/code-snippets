import { classifyKubernetesJob } from './kubernetesJobTerminalConditions';

export function run(s: { updates: Parameters<typeof classifyKubernetesJob>[] }) {
  return s.updates.map(([conditions, active]) => classifyKubernetesJob(conditions, active));
}
