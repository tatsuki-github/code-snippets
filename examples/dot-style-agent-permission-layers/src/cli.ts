import { readFile } from 'node:fs/promises';
import { decideAgentPermission } from './lib/agentPermissionLayers';

export function run(s: { policy: Parameters<typeof decideAgentPermission>[0]; action: Parameters<typeof decideAgentPermission>[1] }) {
  return decideAgentPermission(s.policy, s.action);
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
