import { coalesceBotInbound } from './botInboundCoalescing';

export function run(s: { messages: Parameters<typeof coalesceBotInbound>[0]; now: number }) {
  return coalesceBotInbound(s.messages, s.now, 50);
}
