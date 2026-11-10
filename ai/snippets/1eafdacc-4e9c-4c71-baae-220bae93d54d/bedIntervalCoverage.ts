export type BedRegion = { contig: string; start: number; end: number };

export function measureBedCoverage(text: string, region: BedRegion) {
  const valid = (start: number, end: number) => Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end >= start;
  if (!region.contig || !valid(region.start, region.end)) throw new RangeError('Invalid BED region');
  const intervals: [number, number][] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const match = /^([^\s]+)\t(0|[1-9]\d*)\t(0|[1-9]\d*)$/.exec(line);
    if (!match || !valid(Number(match[2]), Number(match[3]))) throw new SyntaxError('Invalid BED row');
    if (match[1] !== region.contig) continue;
    const start = Math.max(region.start, Number(match[2]));
    const end = Math.min(region.end, Number(match[3]));
    if (start < end) intervals.push([start, end]);
  }
  const merged: [number, number][] = [];
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return { covered: merged.reduce((total, [start, end]) => total + (end - start), 0), intervals: merged };
}
