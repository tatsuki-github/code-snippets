import { readFile } from 'node:fs/promises';
import { verifySquareWebhook } from './lib/squareWebhook';

export async function run(s: { body: string; signature: string; secret: string; url: string }) {
  return {
    accepted: await verifySquareWebhook(s.body, s.signature, s.secret, s.url),
    differentUrl: await verifySquareWebhook(s.body, s.signature, s.secret, s.url + '/'),
    changedBytes: await verifySquareWebhook(new TextEncoder().encode(s.body + '\n'), s.signature, s.secret, s.url),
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
