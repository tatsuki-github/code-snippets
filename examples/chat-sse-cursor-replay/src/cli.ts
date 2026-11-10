import { readFile } from 'node:fs/promises';
import { replayChatSse } from './lib/chatSseReplay';

export function run(s: { wire: string; checkpoint: number }) {
  const bytes = new TextEncoder().encode(s.wire);
  return replayChatSse(new ReadableStream({ start(c) {
    c.enqueue(bytes.subarray(0, 11));
    c.enqueue(bytes.subarray(11));
    c.close();
  } }), s.checkpoint);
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
