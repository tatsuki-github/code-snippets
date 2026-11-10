import { isPublicHttpsUrl } from './safeUrl';

type Card = { id: string; label: string; href: string };

export function resolveChatLinkCards(ids: readonly string[], catalog: readonly Card[], origins: ReadonlySet<string>) {
  if (ids.length > 5 || new Set(ids).size !== ids.length) throw new TypeError('Invalid chat link IDs');
  const entries = new Map<string, Card>();
  for (const card of catalog) {
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(card.id) || entries.has(card.id) ||
        typeof card.label !== 'string' || !card.label.trim() || card.label.length > 120 ||
        !isPublicHttpsUrl(card.href) || !origins.has(new URL(card.href).origin)) throw new TypeError('Unsafe chat link card');
    entries.set(card.id, card);
  }
  return ids.map((id) => {
    const card = entries.get(id);
    if (!card) throw new TypeError('Unknown chat link ID');
    return { label: card.label, href: card.href };
  });
}
