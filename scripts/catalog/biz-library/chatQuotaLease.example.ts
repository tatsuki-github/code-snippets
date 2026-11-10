import { updateChatQuota } from './chatQuotaLease';

export function run(s: { limit: number; actions: Parameters<typeof updateChatQuota>[1][] }) {
  let quota: Parameters<typeof updateChatQuota>[0] = { limit: s.limit, used: 0, leases: [] };
  const steps = s.actions.map((action) => {
    const result: ReturnType<typeof updateChatQuota> = updateChatQuota(quota, action);
    quota = result.quota;
    return result.kind;
  });
  return { steps, used: quota.used };
}
