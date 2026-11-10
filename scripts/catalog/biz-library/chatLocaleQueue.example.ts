import { selectChatLocaleQueue } from './chatLocaleQueue';

export function run(s: { header: string; queues: Parameters<typeof selectChatLocaleQueue>[1] }) {
  return selectChatLocaleQueue(s.header, s.queues);
}
