type TicketIntent = { tenant: string; thread: string; turn: string; category: 'billing' | 'delivery' | 'technical' };

export function planUniqueChatTickets(intents: readonly TicketIntent[], existing: ReadonlySet<string>) {
  const seen = new Set(existing);
  return intents.flatMap((intent) => {
    const { tenant, thread, turn, category } = intent;
    if (![tenant, thread, turn].every((part) => typeof part === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(part)) ||
        !['billing', 'delivery', 'technical'].includes(category)) throw new TypeError('Invalid ticket identity');
    const key = JSON.stringify([tenant, thread, turn, category]);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ key, category, thread, turn, tenant }];
  });
}
