type Publisher = { origin: string; group: string };
type Report = { url: string; claim: string };

export function checkIndependentReports(reports: Report[], publishers: Publisher[], quorum: number) {
  if (!Number.isSafeInteger(quorum) || quorum < 1) throw new RangeError('Invalid publisher quorum');
  const registry = new Map<string, string>();
  for (const { origin, group } of publishers) {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || url.origin !== origin || !group || registry.has(origin)) throw new Error('Invalid publisher origin');
    registry.set(origin, group);
  }
  const byClaim = new Map<string, Map<string, string>>();
  for (const { url, claim } of reports) {
    if (!claim) throw new Error('Missing report claim');
    const parsed = new URL(url);
    const groups = byClaim.get(claim) ?? new Map<string, string>();
    byClaim.set(claim, groups);
    const group = registry.get(parsed.origin);
    if (!group || parsed.username || parsed.password || parsed.protocol !== 'https:') continue;
    parsed.hash = '';
    if (!groups.has(group)) groups.set(group, parsed.href);
  }
  return [...byClaim].map(([claim, groups]) => ({ claim, confirmed: groups.size >= quorum, sources: [...groups.values()] }));
}
