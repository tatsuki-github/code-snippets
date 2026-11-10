import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readSlackCommand } from './lib/slackCommand';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const secret = 'fixture-slack-secret';
  const raw = Buffer.from(new URLSearchParams(input.form).toString());
  const signature = createHmac('sha256', secret).update('v0:' + input.timestamp + ':').update(raw).digest('hex');
  const headers = new Headers({
    'content-type': 'application/x-www-form-urlencoded',
    'x-slack-signature': 'v0=' + signature, 'x-slack-request-timestamp': input.timestamp,
  });
  const command = await readSlackCommand(raw, headers, {
    signingSecret: secret, teamId: 'T001', appId: 'A001', command: '/leave', now: Number(input.timestamp) * 1000,
  });
  const canApprove = command.userId === 'U_LEAD' && command.text === 'queue';
  return { response_type: 'ephemeral', text: canApprove ? '承認待ち 2 件' : '利用できるメニューを確認してください' };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
