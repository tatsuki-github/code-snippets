import { readFile } from 'node:fs/promises';
import { buildKubernetesSandboxJob } from './lib/kubernetesSandboxJobManifest';

export function run(s: { job: Parameters<typeof buildKubernetesSandboxJob>[0]; policy: Parameters<typeof buildKubernetesSandboxJob>[1] }) {
  const result = buildKubernetesSandboxJob(s.job, s.policy);
  const pod = result.spec.template.spec;
  return { runtime: pod.runtimeClassName, token: pod.automountServiceAccountToken,
    nonRoot: pod.securityContext.runAsNonRoot, memory: pod.containers[0].resources.limits.memory };
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
