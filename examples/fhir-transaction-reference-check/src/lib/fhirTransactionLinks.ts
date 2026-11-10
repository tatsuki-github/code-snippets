type Entry = { fullUrl: string; request: { method: string; url: string }; resource: { resourceType: string } & Record<string, unknown> };
type Transaction = { resourceType: string; type: string; entry: Entry[] };

export function checkFhirTransactionLinks(bundle: Transaction) {
  if (bundle.resourceType !== 'Bundle' || bundle.type !== 'transaction' || !Array.isArray(bundle.entry)) {
    throw new TypeError('Expected a FHIR transaction Bundle');
  }
  const urn = /^urn:uuid:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const byUrl = new Set<string>();
  for (const { fullUrl, request, resource } of bundle.entry) {
    if (typeof fullUrl !== 'string' || !urn.test(fullUrl) || byUrl.has(fullUrl.toLowerCase()) ||
        request?.method !== 'POST' || !/^[A-Z][A-Za-z]+$/.test(request.url) || request.url !== resource?.resourceType) {
      throw new TypeError('Invalid or duplicate FHIR transaction entry');
    }
    byUrl.add(fullUrl.toLowerCase());
  }
  let nodes = 0;
  return bundle.entry.map(({ fullUrl, resource }) => {
    const refs = new Set<string>();
    const pending: unknown[] = [resource];
    while (pending.length) {
      if (++nodes > 100_000) throw new RangeError('FHIR node limit exceeded');
      const value = pending.pop();
      if (typeof value !== 'object' || value === null) continue;
      const reference = (value as { reference?: unknown }).reference;
      if (typeof reference === 'string' && /^urn:uuid:/i.test(reference)) {
        const normalized = reference.toLowerCase();
        if (!byUrl.has(normalized)) throw new TypeError('Dangling FHIR UUID reference');
        refs.add(normalized);
      }
      for (const child of Object.values(value)) if (typeof child === 'object' && child !== null) pending.push(child);
    }
    return { fullUrl, resourceType: resource.resourceType, references: [...refs] };
  });
}
