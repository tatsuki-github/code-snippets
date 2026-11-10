type Part = { role: 'user' | 'assistant' | 'tool-call' | 'tool-result'; id?: string; text: string };
type Group = { cost: number; parts: Part[] };

export function composeBudgetedChat(
  history: readonly Group[], fixed: { systemTokens: number; latestUserTokens: number; outputTokens: number }, limit: number,
) {
  const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (!natural(limit) || !Object.values(fixed).every(natural)) throw new TypeError('Invalid chat context budget');
  const reserved = fixed.systemTokens + fixed.latestUserTokens + fixed.outputTokens;
  if (!natural(reserved) || reserved > limit) throw new RangeError('Pinned chat context exceeds budget');
  for (const group of history) {
    if (!natural(group.cost) || !group.parts.length) throw new TypeError('Invalid chat history group');
    const pending = new Set<string>(), seen = new Set<string>();
    for (const part of group.parts) {
      if (part.role === 'tool-call') {
        if (!part.id || seen.has(part.id)) throw new TypeError('Invalid history tool pairing');
        seen.add(part.id);
        pending.add(part.id);
      } else if (part.role === 'tool-result') {
        if (!part.id || !pending.delete(part.id)) throw new TypeError('Invalid history tool pairing');
      } else if (part.role !== 'user' && part.role !== 'assistant') throw new TypeError('Invalid history role');
    }
    if (pending.size) throw new TypeError('Invalid history tool pairing');
  }
  let first = history.length, tokens = reserved;
  while (first > 0 && history[first - 1].cost <= limit - tokens) tokens += history[--first].cost;
  return { parts: history.slice(first).flatMap(({ parts }) => parts), tokens, droppedGroups: first };
}
