import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readTwilioSmsStatus, decideTwilioSmsStatus } from './lib/twilioSmsStatus';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const secret = 'fixture-twilio-token';
  const form = new URLSearchParams(input.form);
  const signed = [...form.keys()].sort().map((key) => key + form.get(key)).join('');
  const signature = createHmac('sha1', secret).update(input.url + signed).digest('base64');
  const received = await readTwilioSmsStatus(form.toString(), signature, {
    publicUrl: input.url, authToken: secret, accountSid: input.form.AccountSid,
  });
  const decision = decideTwilioSmsStatus(input.previous, received.status);
  return { messageSid: received.messageSid, received: received.status, decision, effective: decision === 'apply' ? received.status : input.previous };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
