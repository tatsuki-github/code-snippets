type Artifact = { path: string; bytes: number; mime: string; sha256: string };

export function selectAgentArtifactExport(entries: readonly Artifact[], prefix: string, maxBytes: number, types: ReadonlySet<string>) {
  const path = /^(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
  if (!path.test(prefix) || !Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new TypeError('Invalid artifact export policy');
  let total = 0;
  const seen = new Set<string>();
  return entries.map((entry) => {
    if (!path.test(entry.path) || !entry.path.startsWith(prefix + '/') || seen.has(entry.path) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 0 || !types.has(entry.mime) ||
        !/^[a-f0-9]{64}$/.test(entry.sha256)) throw new TypeError('Invalid agent artifact export');
    seen.add(entry.path);
    if (entry.bytes > maxBytes - total) throw new RangeError('Agent artifact export exceeds limit');
    total += entry.bytes;
    const { path: name, bytes, mime, sha256 } = entry;
    return { path: name, bytes, mime, sha256 };
  });
}
