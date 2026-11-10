import { readFile } from 'node:fs/promises';
import { verifySriAsset } from './lib/sriAssetIntegrity';

export function run(s: { text: string; metadata: string[] }) {
  return Promise.all(s.metadata.map((item) => verifySriAsset(new TextEncoder().encode(s.text), item)));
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
