export function calculateSamCigarSpan(position1: number, cigar: string) {
  if (!Number.isSafeInteger(position1) || position1 < 0) throw new RangeError('Invalid SAM POS');
  if (position1 === 0 || cigar === '*') return null;
  const operation = /([1-9]\d*)([MIDNSHP=X])/y;
  let cursor = 0;
  let referenceBases = 0;
  let queryBases = 0;
  if (!cigar.length || cigar.length > 100_000) throw new SyntaxError('Invalid CIGAR');
  while (cursor < cigar.length) {
    operation.lastIndex = cursor;
    const match = operation.exec(cigar);
    if (!match) throw new SyntaxError('Invalid CIGAR at offset ' + cursor);
    const count = Number(match[1]);
    if (!Number.isSafeInteger(count)) throw new RangeError('CIGAR length exceeds safe integer range');
    if ('MDN=X'.includes(match[2])) referenceBases += count;
    if ('MIS=X'.includes(match[2])) queryBases += count;
    cursor = operation.lastIndex;
  }
  const start = position1 - 1;
  const end = start + referenceBases;
  if (!Number.isSafeInteger(end) || !Number.isSafeInteger(queryBases)) throw new RangeError('CIGAR span exceeds safe integer range');
  return { start, endExclusive: end, referenceBases, queryBases };
}
