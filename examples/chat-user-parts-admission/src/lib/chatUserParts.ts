export function admitUserChatMessage(input: unknown, maxBytes = 8192) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError('Invalid message byte limit');
  const message = input as { role?: unknown; id?: unknown; parts?: unknown[] } | null;
  if (message?.role !== 'user' || typeof message.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(message.id) ||
      !Array.isArray(message.parts) || message.parts.length < 1 || message.parts.length > 16) throw new TypeError('Invalid user message');
  const encoder = new TextEncoder();
  let bytes = 0;
  const text = message.parts.map((part) => {
    const entry = part as { type?: unknown; text?: unknown } | null;
    if (entry?.type !== 'text' || typeof entry.text !== 'string' || entry.text.length > maxBytes) throw new TypeError('Unsupported user message part');
    bytes += encoder.encode(entry.text).length;
    if (bytes > maxBytes) throw new RangeError('User message exceeds byte limit');
    return entry.text;
  }).join('');
  if (!text.trim()) throw new TypeError('Empty user message');
  return { id: message.id, role: 'user', text } as const;
}
