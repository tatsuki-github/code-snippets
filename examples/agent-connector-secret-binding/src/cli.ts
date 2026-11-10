import { readFile } from 'node:fs/promises';
import { resolveAgentConnectorSecret } from './lib/agentConnectorSecretBinding';

export function run(s: { bindings: Parameters<typeof resolveAgentConnectorSecret>[0]; request: Parameters<typeof resolveAgentConnectorSecret>[1]; now: number }) {
  const binding = resolveAgentConnectorSecret(s.bindings, s.request, s.now);
  return { origin: binding.origin, bound: binding.reference === 'fixture/readonly' };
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
