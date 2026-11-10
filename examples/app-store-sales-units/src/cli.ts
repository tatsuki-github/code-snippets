import { readFile } from 'node:fs/promises';
import { sumAppStoreSalesUnits } from './lib/appStoreSalesUnits';

export function run(s: { tsv: string }) {
  return sumAppStoreSalesUnits(s.tsv);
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
