import { planBuildkitSecretFlags } from './buildkitSecretEnvPlan';

export function run(s: { bindings: Parameters<typeof planBuildkitSecretFlags>[0]; approved: string[] }) {
  return planBuildkitSecretFlags(s.bindings, s.approved);
}
