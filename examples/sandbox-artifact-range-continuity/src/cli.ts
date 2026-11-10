import { readFile } from 'node:fs/promises';
import { continueSandboxDownload } from './lib/sandboxArtifactRangeContinuity';

export function run(s: { progress: Parameters<typeof continueSandboxDownload>[0]; response: Parameters<typeof continueSandboxDownload>[1] }) {
  return continueSandboxDownload(s.progress, s.response);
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
