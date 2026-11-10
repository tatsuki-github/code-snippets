import { readFile } from 'node:fs/promises';
import { readTelegramText, type TelegramUpdate } from './lib/telegramTextWebhook';

export function run(s: { update: TelegramUpdate; token: string }) {
  return {
    accepted: readTelegramText(s.update, s.token, 'fixture-token'),
    badToken: readTelegramText(s.update, 'another-token', 'fixture-token'),
    media: readTelegramText({ update_id: 99 }, s.token, 'fixture-token'),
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
