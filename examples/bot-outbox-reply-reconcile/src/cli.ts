import { readFile } from 'node:fs/promises';
import { reconcileBotReply } from './lib/botOutboxReconcile';

export function run(s: { items: Parameters<typeof reconcileBotReply>[1]; exhaustive: boolean }) {
  return reconcileBotReply({ id: 'send-1', thread: 't', digest: 'reply-v1' }, s.items, s.exhaustive);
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
