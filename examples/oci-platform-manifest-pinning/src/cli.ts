import { readFile } from 'node:fs/promises';
import { chooseOciManifest } from './lib/ociPlatformManifestPinning';

export function run(s: { index: Parameters<typeof chooseOciManifest>[0]; platform: Parameters<typeof chooseOciManifest>[1] }) {
  return chooseOciManifest(s.index, s.platform);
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
