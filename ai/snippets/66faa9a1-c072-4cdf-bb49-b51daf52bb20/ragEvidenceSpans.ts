type Evidence = { id: string; version: string; text: string };
type Citation = { id: string; version: string; start: number; end: number; quote: string };

export function verifyRagEvidenceSpans(sources: readonly Evidence[], citations: readonly Citation[]) {
  if (citations.length > 20) throw new RangeError('RAG citation limit exceeded');
  const byId = new Map(sources.map((source) => [JSON.stringify([source.id, source.version]), source]));
  if (byId.size !== sources.length) throw new TypeError('Duplicate RAG evidence identity');
  const points = new Map<Evidence, string[]>();
  return citations.map(({ id, version, start, end, quote }) => {
    const source = byId.get(JSON.stringify([id, version]));
    if (!source || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
        start < 0 || end <= start || end - start > 500 || typeof quote !== 'string') throw new TypeError('Invalid RAG citation span');
    let sequence = points.get(source);
    if (!sequence) { sequence = Array.from(source.text); points.set(source, sequence); }
    if (end > sequence.length || sequence.slice(start, end).join('') !== quote) throw new TypeError('RAG citation does not match source');
    return { id, version, start, end, quote };
  });
}
