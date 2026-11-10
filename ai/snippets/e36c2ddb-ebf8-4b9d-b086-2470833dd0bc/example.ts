import { buildDiscordAiReplies } from './discordAiReply';

export function run(s: { text: string; limit: number }) {
  return buildDiscordAiReplies(s.text, s.limit);
}
