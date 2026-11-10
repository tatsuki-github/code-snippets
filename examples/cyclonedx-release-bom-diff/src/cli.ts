import { readFile } from 'node:fs/promises';
import { diffCycloneDxPackages } from './lib/cycloneDxPurlDiff';

export function run(s: { old: Parameters<typeof diffCycloneDxPackages>[0]; next: Parameters<typeof diffCycloneDxPackages>[1] }) {
  return diffCycloneDxPackages(s.old, s.next);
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
