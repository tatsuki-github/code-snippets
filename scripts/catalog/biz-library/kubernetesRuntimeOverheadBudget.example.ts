import { sandboxPodCapacity } from './kubernetesRuntimeOverheadBudget';

export function run(s: { containers: Parameters<typeof sandboxPodCapacity>[0]; overhead: Parameters<typeof sandboxPodCapacity>[1]; available: Parameters<typeof sandboxPodCapacity>[2] }) {
  return sandboxPodCapacity(s.containers, s.overhead, s.available);
}
