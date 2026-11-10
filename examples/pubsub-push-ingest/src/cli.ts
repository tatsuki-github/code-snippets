import { readFile } from 'node:fs/promises';
import { readPubSubPush, type WrappedPush } from './lib/pubsubPush';

export function run(s: { push: WrappedPush; expectedSubscription: string }) {
  const message = readPubSubPush(s.push, s.expectedSubscription);
  return {
    id: message?.messageId,
    text: message && new TextDecoder('utf-8', { fatal: true }).decode(message.bytes),
    otherSubscription: readPubSubPush(s.push, 'projects/fixture/subscriptions/other'),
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
