import { readFile } from 'node:fs/promises';
import { composeBudgetedChat } from './lib/chatContextGroups';

export function run(s: { history: Parameters<typeof composeBudgetedChat>[0]; fixed: Parameters<typeof composeBudgetedChat>[1]; limit: number }) {
  return composeBudgetedChat(s.history, s.fixed, s.limit);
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
