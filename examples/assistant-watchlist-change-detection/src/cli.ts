import { readFile } from 'node:fs/promises';
import { updateAssistantWatchlist } from './lib/assistantWatchlistChanges';

export function run(s: { state: Parameters<typeof updateAssistantWatchlist>[0]; observations: Parameters<typeof updateAssistantWatchlist>[1]; limit: number }) {
  return updateAssistantWatchlist(s.state, s.observations, s.limit);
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
