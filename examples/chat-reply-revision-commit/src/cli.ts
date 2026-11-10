import { readFile } from 'node:fs/promises';
import { commitChatReply } from './lib/chatReplyCommit';

export function run(s: { chat: Parameters<typeof commitChatReply>[0]; revision: number; reply: string }) {
  const first = commitChatReply(s.chat, 'turn-a', s.revision, s.reply);
  const retry = commitChatReply(first.chat, 'turn-a', s.revision, s.reply);
  return { first, retry: retry.kind };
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
