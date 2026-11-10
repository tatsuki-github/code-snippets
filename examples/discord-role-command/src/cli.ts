import { generateKeyPairSync, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { readDiscordInteraction } from './lib/discordInteraction';

async function run() {
  const [path, extra] = process.argv.slice(2);
  if (!path || extra !== undefined) throw new Error('使い方: npm start -- samples/scenario.json');
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)));
  const keys = generateKeyPairSync('ed25519');
  const publicKeyHex = keys.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
  const receive = async (body: object) => {
    const raw = Buffer.from(JSON.stringify(body));
    const signature = sign(null, Buffer.concat([Buffer.from(input.timestamp), raw]), keys.privateKey).toString('hex');
    return readDiscordInteraction(raw, new Headers({
      'x-signature-ed25519': signature, 'x-signature-timestamp': input.timestamp,
    }), { publicKeyHex, applicationId: input.applicationId, now: Number(input.timestamp) * 1000 });
  };
  const ping = await receive({ type: 1 });
  const command = await receive({ ...input.command, application_id: input.applicationId });
  if (ping.kind !== 'ping' || command.kind !== 'command' || command.name !== 'role-status') throw new Error('unexpected interaction');
  return { ping: ping.response, command: { type: 4, data: { flags: 64, content: '権限確認を受け付けました' } } };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
