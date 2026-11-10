import { readFile } from 'node:fs/promises';
import { planBuildkitSecretFlags } from './lib/buildkitSecretEnvPlan';

export function run(s: { bindings: Parameters<typeof planBuildkitSecretFlags>[0]; approved: string[] }) {
  return planBuildkitSecretFlags(s.bindings, s.approved);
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
