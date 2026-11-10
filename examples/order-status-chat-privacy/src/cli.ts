import { readFile } from 'node:fs/promises';
import { discloseOrderChatStatus } from './lib/orderChatDisclosure';

export function run(s: { order: Parameters<typeof discloseOrderChatStatus>[0]; scope: Parameters<typeof discloseOrderChatStatus>[1] }) {
  return { allowed: discloseOrderChatStatus(s.order, s.scope), other: discloseOrderChatStatus(s.order, { ...s.scope, owner: 'other' }) };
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
