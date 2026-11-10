export function buildDiscordAiReplies(text: string, limit = 2000) {
  if (!Number.isSafeInteger(limit) || limit < 2 || limit > 2000 ||
      typeof text !== 'string' || !text.trim() || text.length > 20_000) throw new TypeError('Invalid Discord reply text or limit');
  const messages = [];
  for (let start = 0; start < text.length;) {
    let end = Math.min(text.length, start + limit);
    if (end < text.length) {
      const newline = text.lastIndexOf('\n', end - 1);
      if (newline >= start + limit / 2) end = newline + 1;
      else if (/[\uD800-\uDBFF]/.test(text[end - 1]) && /[\uDC00-\uDFFF]/.test(text[end])) end--;
    }
    const content = text.slice(start, end);
    messages.push({ content, allowed_mentions: { parse: [], replied_user: false }, flags: 4 });
    start = end;
  }
  return messages;
}
