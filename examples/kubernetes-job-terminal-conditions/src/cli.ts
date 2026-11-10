import { readFile } from 'node:fs/promises';
import { classifyKubernetesJob } from './lib/kubernetesJobTerminalConditions';

export function run(s: { updates: Parameters<typeof classifyKubernetesJob>[] }) {
  return s.updates.map(([conditions, active]) => classifyKubernetesJob(conditions, active));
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
