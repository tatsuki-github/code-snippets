import { readFile } from 'node:fs/promises';
import { verifySvixWebhook, type SvixHeaders } from './lib/svixWebhook';

export async function run(s: { body: string; headers: SvixHeaders; secret: string; now: number }) {
  return {
    valid: await verifySvixWebhook(s.body, s.headers, s.secret, s.now),
    swapped: await verifySvixWebhook(s.body, { ...s.headers, id: 'msg_43' }, s.secret, s.now),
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
