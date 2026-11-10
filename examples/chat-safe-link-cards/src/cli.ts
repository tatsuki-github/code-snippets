import { readFile } from 'node:fs/promises';
import { resolveChatLinkCards } from './lib/chatSafeLinkCards';

export function run(s: { ids: string[] }) {
  return resolveChatLinkCards(s.ids, [{ id: 'shipping', label: '配送案内', href: 'https://help.example/shipping' }], new Set(['https://help.example']));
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
