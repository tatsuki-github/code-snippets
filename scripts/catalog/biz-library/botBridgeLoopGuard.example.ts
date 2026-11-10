import { guardBotBridge } from './botBridgeLoopGuard';

export function run(s: { messages: Parameters<typeof guardBotBridge>[0][] }) {
  return s.messages.map((message) => guardBotBridge(message, 'discord', new Set(['discord'])));
}
