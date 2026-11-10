import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readWorksTextMessage } from './lib/lineWorksCallback';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const secret = 'fixture-works-secret';
  const raw = Buffer.from(JSON.stringify(input.event));
  const headers = new Headers({
    'X-WORKS-BotId': input.botId,
    'X-WORKS-Signature': createHmac('sha256', secret).update(raw).digest('base64'),
  });
  return readWorksTextMessage(raw, headers, { botId: input.botId, botSecret: secret, domainId: input.domainId });
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
