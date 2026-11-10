import { readFile } from 'node:fs/promises';
import { recoverBotThread } from './lib/botThreadRehydrate';

export function run(s: { saved: Parameters<typeof recoverBotThread>[1]; now: number }) {
  return recoverBotThread({ adapter: 'discord', workspace: 'a', thread: 't1' }, s.saved, 2, s.now);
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
