import { admitUserChatMessage } from './chatUserParts';

export function run(s: { message: unknown; maxBytes?: number }) {
  return admitUserChatMessage(s.message, s.maxBytes);
}
