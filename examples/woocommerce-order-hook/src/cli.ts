import { readFile } from 'node:fs/promises';
import { readWooOrderNotification } from './lib/wooOrderWebhook';

export async function run(s: { body: string; signature: string; topic: string; secret: string }) {
  return {
    order: await readWooOrderNotification(s.body, s.signature, s.topic, s.secret),
    modified: await readWooOrderNotification(s.body.replace('42', '43'), s.signature, s.topic, s.secret),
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
