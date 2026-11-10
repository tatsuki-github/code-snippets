import { readUtf8Lines } from './ndjsonStream';

export async function summarizeFastqReads(chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>) {
  const record: string[] = [];
  let reads = 0;
  let bases = 0;
  let q30 = 0;
  for await (const { line, text } of readUtf8Lines(chunks)) {
    record.push(text);
    if (record.length !== 4) continue;
    const [header, sequence, separator, quality] = record;
    if (!/^@\S/.test(header) || !/^[ACGTN]+$/i.test(sequence) || !separator.startsWith('+') ||
        (separator.length > 1 && separator.slice(1) !== header.slice(1)) ||
        !/^[!-~]+$/.test(quality) || quality.length !== sequence.length) {
      throw new SyntaxError('Invalid FASTQ record ending at line ' + line);
    }
    reads++;
    bases += sequence.length;
    for (const char of quality) if (char.charCodeAt(0) - 33 >= 30) q30++;
    record.length = 0;
  }
  if (record.length) throw new SyntaxError('Truncated FASTQ record');
  return { reads, bases, q30, q30Fraction: bases ? q30 / bases : null };
}
