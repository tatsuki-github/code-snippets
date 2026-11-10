import { planWhatsAppAiReply } from './whatsappAiReplyWindow';

export function run(s: { chat: Parameters<typeof planWhatsAppAiReply>[0]; now: number }) {
  return planWhatsAppAiReply(s.chat, s.now);
}
