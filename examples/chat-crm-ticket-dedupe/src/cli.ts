import { readFile } from 'node:fs/promises';
import { planUniqueChatTickets } from './lib/chatTicketDedupe';

export function run(s: { items: Parameters<typeof planUniqueChatTickets>[0]; existing: string[] }) {
  return planUniqueChatTickets(s.items, new Set(s.existing));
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
