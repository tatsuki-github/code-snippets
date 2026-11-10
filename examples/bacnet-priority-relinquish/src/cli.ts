import { readFile } from 'node:fs/promises';
import { simulateBacnetPriorities, type PriorityCommand } from './lib/bacnetPrioritySimulation';

export function run(s: { fallback: number; commands: PriorityCommand[] }) {
  return simulateBacnetPriorities(Array(16).fill(null), s.fallback, s.commands);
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
