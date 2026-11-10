import { readFile } from 'node:fs/promises';
import { selectDropboxChanges } from './lib/dropboxWebhook';

export async function run(s: { body: string; signature: string; secret: string; connected: string[] }) {
  return {
    accounts: await selectDropboxChanges(s.body, s.signature, s.secret, new Set(s.connected)),
    denied: await selectDropboxChanges(s.body, 'bad', s.secret, new Set(s.connected)),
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
