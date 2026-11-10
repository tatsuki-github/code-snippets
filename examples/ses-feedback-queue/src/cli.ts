import { readFile } from 'node:fs/promises';
import { classifySesFeedback } from './lib/sesEmailFeedback';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  if (!Array.isArray(input.notifications)) throw new TypeError('SES 通知の配列が必要です');
  return input.notifications.map((notification: unknown) => classifySesFeedback(notification, input.account));
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
