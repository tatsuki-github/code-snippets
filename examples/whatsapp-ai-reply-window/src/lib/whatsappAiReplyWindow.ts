type Chat = { lastInboundAt: number | null; optedOut: boolean; templateOptIn: boolean; template?: string };

export function planWhatsAppAiReply(chat: Chat, now: number) {
  if (!Number.isSafeInteger(now) || now < 0 || typeof chat.optedOut !== 'boolean' || typeof chat.templateOptIn !== 'boolean' ||
      (chat.lastInboundAt !== null && (!Number.isSafeInteger(chat.lastInboundAt) ||
        chat.lastInboundAt < 0 || chat.lastInboundAt > now))) throw new TypeError('Invalid WhatsApp conversation time');
  if (chat.optedOut) return { kind: 'hold', reason: 'opted-out' } as const;
  if (chat.lastInboundAt !== null && now - chat.lastInboundAt < 86_400_000) return { kind: 'free-form' } as const;
  if (chat.templateOptIn && chat.template && /^[a-z0-9_]{1,120}$/.test(chat.template)) {
    return { kind: 'template', name: chat.template } as const;
  }
  return { kind: 'hold', reason: 'closed-window' } as const;
}
