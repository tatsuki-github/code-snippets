import { readFile } from 'node:fs/promises';
import { inspectFitsPrimaryHeader } from './lib/fitsPrimaryHeader';

export function run(s: { cards: string[] }) {
  const header = s.cards.map((card) => card.padEnd(80)).join('');
  return inspectFitsPrimaryHeader(new TextEncoder().encode(header.padEnd(Math.ceil(header.length / 2880) * 2880)));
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
