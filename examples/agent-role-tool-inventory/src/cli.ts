import { readFile } from 'node:fs/promises';
import { selectAgentToolScope } from './lib/agentToolScope';

export function run(s: { catalog: Parameters<typeof selectAgentToolScope>[0]; scopes: string[] }) {
  return selectAgentToolScope(s.catalog, { role: 'operator', scopes: new Set(s.scopes), allowWrites: true });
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
