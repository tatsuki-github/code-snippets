import { readFile } from 'node:fs/promises';
import { assembleA2ATextArtifact } from './lib/a2aArtifactAssembly';

export function run(s: { parts: Parameters<typeof assembleA2ATextArtifact>[1] }) {
  return assembleA2ATextArtifact('report', s.parts);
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
