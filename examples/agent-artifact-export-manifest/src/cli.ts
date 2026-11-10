import { readFile } from 'node:fs/promises';
import { selectAgentArtifactExport } from './lib/agentArtifactExport';

export function run(s: { files: Parameters<typeof selectAgentArtifactExport>[0]; max: number }) {
  return selectAgentArtifactExport(s.files, 'output', s.max, new Set(['text/plain']));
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
