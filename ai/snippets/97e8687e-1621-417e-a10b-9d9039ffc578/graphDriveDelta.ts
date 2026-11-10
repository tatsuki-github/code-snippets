export type DriveDeltaItem = { id: string; deleted?: object } & Record<string, unknown>;
export type DriveDeltaPage = { value: DriveDeltaItem[]; '@odata.nextLink'?: string; '@odata.deltaLink'?: string };

function graphUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== 'https://graph.microsoft.com' || url.username || url.password || value.includes('#')) {
    throw new TypeError('Unexpected Graph delta origin');
  }
  return url.href;
}

export async function collectGraphDriveDelta(
  initial: string, getPage: (url: string) => Promise<DriveDeltaPage>, maxPages = 100,
) {
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new RangeError('Invalid Graph page limit');
  const changes = new Map<string, { id: string; removed: boolean; item: DriveDeltaItem }>();
  const visited = new Set<string>();
  let url = graphUrl(initial);
  for (let count = 0; count < maxPages; count++) {
    if (visited.has(url)) throw new Error('Graph delta pagination cycle');
    visited.add(url);
    const page = await getPage(url);
    const next = page['@odata.nextLink'];
    const delta = page['@odata.deltaLink'];
    if (Boolean(next) === Boolean(delta) || !Array.isArray(page.value)) throw new TypeError('Invalid Graph delta page');
    for (const item of page.value) {
      if (typeof item?.id !== 'string' || !item.id) throw new TypeError('Missing Graph item ID');
      changes.set(item.id, { id: item.id, removed: item.deleted != null, item });
    }
    if (delta) return { changes: [...changes.values()], checkpoint: graphUrl(delta) };
    url = graphUrl(next!);
  }
  throw new RangeError('Graph delta page limit exceeded');
}
