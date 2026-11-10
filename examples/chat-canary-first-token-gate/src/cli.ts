import { readFile } from 'node:fs/promises';
import { gateChatCanary } from './lib/chatCanarySlo';

export function run(s: { rows: Parameters<typeof gateChatCanary>[0]; policy: Parameters<typeof gateChatCanary>[1] }) {
  return gateChatCanary(s.rows, s.policy);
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
