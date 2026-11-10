type Result = { ok: true; firstTokenMs: number } | { ok: false };
type Policy = { minimum: number; maxP95Ms: number; maxErrorRate: number };

export function gateChatCanary(rows: readonly Result[], policy: Policy) {
  if (!Number.isSafeInteger(policy.minimum) || policy.minimum < 1 || !Number.isFinite(policy.maxP95Ms) ||
      policy.maxP95Ms < 0 || !Number.isFinite(policy.maxErrorRate) || policy.maxErrorRate < 0 || policy.maxErrorRate > 1) {
    throw new TypeError('Invalid chat canary policy');
  }
  const samples: number[] = [];
  for (const row of rows) {
    if (row.ok !== true && row.ok !== false) throw new TypeError('Invalid chat canary sample');
    if (!row.ok) continue;
    if (!Number.isFinite(row.firstTokenMs) || row.firstTokenMs < 0) throw new TypeError('Invalid chat first-token latency');
    samples.push(row.firstTokenMs);
  }
  samples.sort((a, b) => a - b);
  const p95 = samples.length ? samples[Math.ceil(samples.length * 0.95) - 1] : null;
  const errorRate = rows.length ? (rows.length - samples.length) / rows.length : null;
  const reasons: string[] = [];
  if (rows.length < policy.minimum || !samples.length) reasons.push('insufficient');
  if (p95 !== null && p95 > policy.maxP95Ms) reasons.push('latency');
  if (errorRate !== null && errorRate > policy.maxErrorRate) reasons.push('errors');
  return { ok: !reasons.length, p95, errorRate, reasons };
}
