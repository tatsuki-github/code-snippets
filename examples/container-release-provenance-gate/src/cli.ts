import { readFile } from 'node:fs/promises';
import { checkContainerRelease } from './lib/containerReleaseProvenanceGate';

export function run(s: { digest: string; evidence: Parameters<typeof checkContainerRelease>[1]; builders: string[]; now: number; maxAge: number }) {
  return checkContainerRelease(s.digest, s.evidence, s.builders, s.now, s.maxAge);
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
