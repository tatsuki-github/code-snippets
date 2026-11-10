import { reduceChatGeneration, type ChatEvent, type ChatView } from './chatGenerationReducer';

export function run(s: { events: ChatEvent[] }) {
  return s.events.reduce<ChatView | null>(reduceChatGeneration, null);
}
