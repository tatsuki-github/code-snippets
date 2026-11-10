import { buildJobNetworkPolicy } from './kubernetesJobNetworkPolicy';

export function run(s: { namespace: string; job: string; peers: Parameters<typeof buildJobNetworkPolicy>[2] }) {
  return buildJobNetworkPolicy(s.namespace, s.job, s.peers).spec;
}
