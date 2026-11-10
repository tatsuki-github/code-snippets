import { readUtf8Lines } from './ndjsonStream';

export async function* selectVcfSnvs(
  chunks: AsyncIterable<Uint8Array> | Iterable<Uint8Array>, region: { contig: string; first: number; last: number },
) {
  if (!region.contig || !Number.isSafeInteger(region.first) || !Number.isSafeInteger(region.last) ||
      region.first < 1 || region.last < region.first) throw new RangeError('Invalid VCF target region');
  let header = false;
  for await (const { line, text } of readUtf8Lines(chunks)) {
    if (!header) {
      if (line === 1 && !/^##fileformat=VCFv4\.\d+$/.test(text)) throw new SyntaxError('Missing VCF format');
      if (text.startsWith('##')) continue;
      const columns = text.split('\t');
      if (columns.slice(0, 8).join('\t') !== '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO') {
        throw new SyntaxError('Missing VCF column header');
      }
      header = true;
      continue;
    }
    const fields = text.split('\t');
    const [contig, pos, , ref, alternatives, , filter] = fields;
    const position = Number(pos);
    if (fields.length < 8 || !/^[1-9]\d*$/.test(pos) || !Number.isSafeInteger(position)) {
      throw new SyntaxError('Invalid VCF row at line ' + line);
    }
    if (contig !== region.contig || position < region.first || position > region.last || filter !== 'PASS' || !/^[ACGT]$/i.test(ref)) continue;
    const reference = ref.toUpperCase();
    for (const alt of new Set(alternatives.toUpperCase().split(','))) {
      if (/^[ACGT]$/.test(alt) && alt !== reference) yield { contig, position, ref: reference, alt };
    }
  }
  if (!header) throw new SyntaxError('Missing VCF column header');
}
