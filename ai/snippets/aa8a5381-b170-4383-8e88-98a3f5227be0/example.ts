import { commitChatReply } from './chatReplyCommit';

export function run(s: { chat: Parameters<typeof commitChatReply>[0]; revision: number; reply: string }) {
  const first = commitChatReply(s.chat, 'turn-a', s.revision, s.reply);
  const retry = commitChatReply(first.chat, 'turn-a', s.revision, s.reply);
  return { first, retry: retry.kind };
}
