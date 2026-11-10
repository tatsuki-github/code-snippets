import { isPublicHttpsUrl } from './safeUrl';

type Card = { id: string; skills: string[]; interfaces: { url: string; binding: string }[] };

export function selectA2ASkillEndpoint(card: Card, requested: { agent: string; skill: string; binding: string; origins: ReadonlySet<string> }) {
  if (!requested.agent || !requested.skill || !requested.binding || card.id !== requested.agent ||
      !card.skills.includes(requested.skill)) return null;
  const choices = new Set<string>();
  for (const entry of card.interfaces) {
    if (entry.binding !== requested.binding) continue;
    if (!isPublicHttpsUrl(entry.url)) throw new TypeError('Unsafe A2A agent endpoint');
    const url = new URL(entry.url);
    if (!requested.origins.has(url.origin) || url.search || entry.url.includes('#')) throw new TypeError('Untrusted A2A agent endpoint');
    choices.add(url.href);
  }
  if (choices.size > 1) throw new TypeError('Ambiguous A2A agent endpoint');
  return choices.values().next().value ?? null;
}
