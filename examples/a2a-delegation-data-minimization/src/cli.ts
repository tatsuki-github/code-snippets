import { readFile } from 'node:fs/promises';
import { scopeA2ADelegation } from './lib/a2aDelegationScope';

export function run(s: { path: string[]; data: Record<string, unknown> }) {
  return scopeA2ADelegation(s.path, s.data, { target: 'reporter', fields: ['topic', 'period'], maxHops: 3 });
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
