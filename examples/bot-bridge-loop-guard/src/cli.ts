import { readFile } from 'node:fs/promises';
import { guardBotBridge } from './lib/botBridgeLoopGuard';

export function run(s: { messages: Parameters<typeof guardBotBridge>[0][] }) {
  return s.messages.map((message) => guardBotBridge(message, 'discord', new Set(['discord'])));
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
