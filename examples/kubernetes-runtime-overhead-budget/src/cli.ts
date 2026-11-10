import { readFile } from 'node:fs/promises';
import { sandboxPodCapacity } from './lib/kubernetesRuntimeOverheadBudget';

export function run(s: { containers: Parameters<typeof sandboxPodCapacity>[0]; overhead: Parameters<typeof sandboxPodCapacity>[1]; available: Parameters<typeof sandboxPodCapacity>[2] }) {
  return sandboxPodCapacity(s.containers, s.overhead, s.available);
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
