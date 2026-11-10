import { reconcileBotReply } from './botOutboxReconcile';

export function run(s: { items: Parameters<typeof reconcileBotReply>[1]; exhaustive: boolean }) {
  return reconcileBotReply({ id: 'send-1', thread: 't', digest: 'reply-v1' }, s.items, s.exhaustive);
}
