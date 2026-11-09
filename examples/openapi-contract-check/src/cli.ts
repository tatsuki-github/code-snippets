import { readFile } from 'node:fs/promises';
import { diffOpenApiCompatibility } from './lib/openapiCompatibility';

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2) throw new Error('使い方: npm start -- before.json after.json');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const [before, after] = await Promise.all(args.map(async (path) => JSON.parse(decoder.decode(await readFile(path)))));
  const changes = diffOpenApiCompatibility(before, after);
  process.stdout.write(JSON.stringify(changes, null, 2) + '\n');
  process.exitCode = changes.length > 0 ? 1 : 0;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
