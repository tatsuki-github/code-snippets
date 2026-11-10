type Tenant = { id: string; running: number; limit: number };
type Job = { id: string; tenant: string; expiresAt: number };

export function pickAgentJobs(tenants: Tenant[], jobs: Job[], cursor: string | null, capacity: number, now: number) {
  if (!Number.isSafeInteger(capacity) || capacity < 0 || !Number.isSafeInteger(now)) throw new RangeError('Invalid queue capacity');
  const byTenant = new Map<string, { slots: number; jobs: string[]; offset: number }>();
  for (const { id, running, limit } of tenants) {
    if (!id || byTenant.has(id) || !Number.isSafeInteger(running) || !Number.isSafeInteger(limit) ||
        running < 0 || limit < 0) throw new Error('Invalid tenant capacity');
    byTenant.set(id, { slots: Math.max(0, limit - running), jobs: [], offset: 0 });
  }
  const seen = new Set<string>();
  for (const { id, tenant, expiresAt } of jobs) {
    const entry = byTenant.get(tenant);
    const key = JSON.stringify([tenant, id]);
    if (!entry || !id || seen.has(key) || !Number.isSafeInteger(expiresAt)) throw new Error('Invalid queued job');
    seen.add(key);
    if (expiresAt > now) entry.jobs.push(id);
  }
  const order = [...byTenant.keys()].sort();
  const following = cursor === null ? 0 : order.findIndex((id) => id > cursor);
  const start = Math.max(0, following);
  const active = [...order.slice(start), ...order.slice(0, start)].filter((id) => {
    const entry = byTenant.get(id)!;
    return entry.slots > 0 && entry.jobs.length > 0;
  });
  const selected: { tenant: string; job: string }[] = [];
  while (active.length && selected.length < capacity) {
    const tenant = active.shift()!;
    const entry = byTenant.get(tenant)!;
    selected.push({ tenant, job: entry.jobs[entry.offset++] });
    if (--entry.slots > 0 && entry.offset < entry.jobs.length) active.push(tenant);
  }
  return { selected, cursor: selected.at(-1)?.tenant ?? cursor };
}
