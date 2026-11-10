import { readFile } from 'node:fs/promises';
import { planSandboxArchive } from './lib/sandboxArchiveExtractionManifest';

export function run(s: { entries: Parameters<typeof planSandboxArchive>[0]; budget: Parameters<typeof planSandboxArchive>[1] }) {
  return planSandboxArchive(s.entries, s.budget);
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
