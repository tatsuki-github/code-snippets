import { readUtf8Lines } from './ndjsonStream';

type SequenceStats = { id: string; bases: number; called: number; gc: number };
export async function* readFastaReferenceStats(chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>) {
  const seen = new Set<string>();
  let current: SequenceStats | undefined;
  function complete(stats: SequenceStats) {
    if (!stats.bases) throw new SyntaxError('Empty FASTA sequence: ' + stats.id);
    return { ...stats, gcFraction: stats.called ? stats.gc / stats.called : null };
  }
  for await (const { line, text } of readUtf8Lines(chunks)) {
    if (!text.trim()) continue;
    if (text.startsWith('>')) {
      const id = /^>(\S+)(?:\s|$)/.exec(text)?.[1];
      if (!id || seen.has(id)) throw new SyntaxError('Invalid or duplicate FASTA ID at line ' + line);
      if (seen.size >= 100_000) throw new RangeError('FASTA record limit exceeded');
      seen.add(id);
      if (current) yield complete(current);
      current = { id, bases: 0, called: 0, gc: 0 };
      continue;
    }
    if (!current || !/^[ACGTRYSWKMBDHVN]+$/i.test(text)) throw new SyntaxError('Invalid FASTA sequence at line ' + line);
    current.bases += text.length;
    for (const base of text.toUpperCase()) {
      if (base === 'G' || base === 'C') current.gc++;
      if (base === 'G' || base === 'C' || base === 'A' || base === 'T') current.called++;
    }
  }
  if (!current) throw new SyntaxError('Missing FASTA sequence');
  yield complete(current);
}
