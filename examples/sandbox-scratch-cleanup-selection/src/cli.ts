import { readFile } from 'node:fs/promises';
import { pickSandboxCleanup } from './lib/sandboxScratchCleanupSelection';

export function run(s: { items: Parameters<typeof pickSandboxCleanup>[0]; controller: string; now: number; limit: number }) {
  return pickSandboxCleanup(s.items, s.controller, s.now, s.limit);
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
