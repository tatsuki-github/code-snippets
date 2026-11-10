type Turn = { requestId: string; state: 'pending' } | { requestId: string; state: 'complete'; reply: string };
type Chat = { revision: number; turns: Turn[] };

export function commitChatReply(chat: Chat, requestId: string, expectedRevision: number, reply: string) {
  if (!Number.isSafeInteger(chat.revision) || chat.revision < 0 || !Number.isSafeInteger(expectedRevision) ||
      expectedRevision < 0 || !requestId || !reply.trim() || reply.length > 20_000) throw new TypeError('Invalid chat commit');
  const matches = chat.turns.filter((turn) => turn.requestId === requestId);
  if (matches.length !== 1) throw new TypeError('Unknown or duplicate chat request');
  const turn = matches[0];
  if (turn.state === 'complete') {
    if (turn.reply !== reply) throw new TypeError('Conflicting chat retry');
    return { kind: 'duplicate', chat } as const;
  }
  if (chat.revision !== expectedRevision) return { kind: 'stale', chat } as const;
  if (!Number.isSafeInteger(chat.revision + 1)) throw new RangeError('Chat revision overflow');
  const completed: Turn = { requestId, state: 'complete', reply };
  return { kind: 'committed', chat: { revision: chat.revision + 1, turns: chat.turns.map((item) => item === turn ? completed : item) } } as const;
}
