import { decideKubernetesOutput } from './kubernetesJobOutputBeforeTtl';

export function run(s: Parameters<typeof decideKubernetesOutput>) {
  return decideKubernetesOutput(...s);
}
