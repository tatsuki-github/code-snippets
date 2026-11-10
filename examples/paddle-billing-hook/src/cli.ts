import { readFile } from 'node:fs/promises';
import { readPaddleEvent } from './lib/paddleWebhook';

export async function run(s: { body: string; header: string; secret: string; now: number }) {
  return {
    accepted: await readPaddleEvent(s.body, s.header, s.secret, s.now),
    expired: await readPaddleEvent(s.body, s.header, s.secret, s.now + 6000),
    ambiguous: await readPaddleEvent(s.body, 'ts=1790000000;' + s.header, s.secret, s.now),
  };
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
