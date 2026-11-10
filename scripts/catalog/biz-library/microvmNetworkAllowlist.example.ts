import { sandboxEgressPolicy } from './microvmNetworkAllowlist';

export function run(s: { requested: string[]; approved: string[] }) {
  return sandboxEgressPolicy(s.requested, s.approved);
}
