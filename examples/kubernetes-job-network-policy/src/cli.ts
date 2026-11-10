import { readFile } from 'node:fs/promises';
import { buildJobNetworkPolicy } from './lib/kubernetesJobNetworkPolicy';

export function run(s: { namespace: string; job: string; peers: Parameters<typeof buildJobNetworkPolicy>[2] }) {
  return buildJobNetworkPolicy(s.namespace, s.job, s.peers).spec;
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
