import { buildKubernetesSandboxJob } from './kubernetesSandboxJobManifest';

export function run(s: { job: Parameters<typeof buildKubernetesSandboxJob>[0]; policy: Parameters<typeof buildKubernetesSandboxJob>[1] }) {
  const result = buildKubernetesSandboxJob(s.job, s.policy);
  const pod = result.spec.template.spec;
  return { runtime: pod.runtimeClassName, token: pod.automountServiceAccountToken,
    nonRoot: pod.securityContext.runAsNonRoot, memory: pod.containers[0].resources.limits.memory };
}
