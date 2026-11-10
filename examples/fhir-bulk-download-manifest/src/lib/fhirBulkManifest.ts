type BulkFile = { type: string; url: string };
type BulkManifest = { transactionTime: string; requiresAccessToken: boolean; output: BulkFile[]; error: BulkFile[] };

export function planFhirBulkDownloads(
  manifest: BulkManifest, allowedOrigins: ReadonlySet<string>, tokenOrigins: ReadonlySet<string>,
) {
  if (typeof manifest.requiresAccessToken !== 'boolean' || !Array.isArray(manifest.output) || !Array.isArray(manifest.error) ||
      typeof manifest.transactionTime !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/.test(manifest.transactionTime) ||
      !Number.isFinite(Date.parse(manifest.transactionTime))) throw new TypeError('Invalid FHIR export manifest');
  const used = new Set<string>();
  const group = (files: BulkFile[], error: boolean) => files.map(({ type, url: raw }) => {
    if (typeof raw !== 'string' || !/^[A-Z][A-Za-z]+$/.test(type) || (error && type !== 'OperationOutcome')) {
      throw new TypeError('Invalid FHIR export file');
    }
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || raw.includes('#') || !allowedOrigins.has(url.origin) ||
        (manifest.requiresAccessToken && !tokenOrigins.has(url.origin)) || used.has(url.href)) {
      throw new TypeError('Untrusted or duplicate FHIR export URL');
    }
    used.add(url.href);
    return { type, url: url.href, bearer: manifest.requiresAccessToken };
  });
  const output = group(manifest.output, false);
  const errors = group(manifest.error, true);
  return { complete: errors.length === 0, output, errors };
}
