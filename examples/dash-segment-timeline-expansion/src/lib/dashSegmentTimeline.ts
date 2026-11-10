export type SegmentTime = { t?: number; d: number; r?: number };

export function expandDashTimeline(entries: readonly SegmentTime[], periodEnd?: number, limit = 10_000) {
  const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (!natural(limit) || !limit || (periodEnd !== undefined && !natural(periodEnd))) throw new RangeError('Invalid DASH timeline limit');
  const result: { time: number; duration: number }[] = [];
  let cursor = 0;
  for (const [index, { t = cursor, d, r = 0 }] of entries.entries()) {
    if (!natural(t) || t < cursor || !natural(d) || !d || !Number.isSafeInteger(r) || r < -1) throw new SyntaxError('Invalid DASH timeline entry');
    let count = r + 1;
    if (r === -1) {
      const boundary = index === entries.length - 1 ? periodEnd : entries[index + 1].t;
      if (boundary === undefined || !natural(boundary) || boundary <= t ||
          (index < entries.length - 1 && (boundary - t) % d !== 0)) throw new SyntaxError('Unbounded or misaligned DASH repeat');
      count = Math.ceil((boundary - t) / d);
    }
    if (count > limit - result.length || !natural(t + count * d)) throw new RangeError('DASH timeline expansion limit exceeded');
    for (let i = 0; i < count; i++) result.push({ time: t + i * d, duration: d });
    cursor = t + count * d;
  }
  return result;
}
