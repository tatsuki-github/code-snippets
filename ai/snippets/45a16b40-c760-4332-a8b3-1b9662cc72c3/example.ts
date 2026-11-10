import { routeBotAttachments } from './botChannelAttachmentRouting';

export function run(s: { files: Parameters<typeof routeBotAttachments>[0]; channel: Parameters<typeof routeBotAttachments>[1] }) {
  return routeBotAttachments(s.files, s.channel);
}
