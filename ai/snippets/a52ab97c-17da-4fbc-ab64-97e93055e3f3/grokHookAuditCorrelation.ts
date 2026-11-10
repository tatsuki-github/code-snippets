type Record = { tenant: string; request: string; application: string; reference?: string };
type Event = { tenant: string; request: string; event: 'denied' | 'failed_open' | 'failed_closed' };

export function correlateGrokHookAudit(records: Record[], events: Event[]) {
  const key = (entry: { tenant: string; request: string }) => JSON.stringify([entry.tenant, entry.request]);
  const lookup = new Map<string, Record>();
  for (const record of records) {
    if (!record.tenant || !record.request || lookup.has(key(record))) throw new Error('Invalid or duplicate hook request');
    lookup.set(key(record), record);
  }
  return events.flatMap((entry) => {
    const record = lookup.get(key(entry));
    if (record?.application === 'config-test') return [];
    const reference = record?.reference;
    return [{ tenant: entry.tenant, request: entry.request, event: entry.event, matched: Boolean(record),
      reference: reference && /^[A-Za-z0-9._:/-]{1,50}$/.test(reference) ? reference : null }];
  });
}
