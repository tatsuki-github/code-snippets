import { readFile } from 'node:fs/promises';
import { readZoomWebhook } from './lib/zoomWebhook';

export async function run(s: { body: string; signature: string; timestamp: string; secret: string; now: number }) {
  return {
    challenge: await readZoomWebhook(s.body, s.signature, s.timestamp, s.secret, s.now),
    tampered: await readZoomWebhook(s.body + ' ', s.signature, s.timestamp, s.secret, s.now),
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
