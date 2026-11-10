type Workspace = { id: string; generation: number; managedBy: string; expiresAt: number; active: boolean };

export function pickSandboxCleanup(items: Workspace[], controller: string, now: number, limit: number) {
  if (!controller || !Number.isSafeInteger(now) || !Number.isSafeInteger(limit) || limit < 1) throw new Error('Invalid cleanup scope');
  const seen = new Set<string>();
  return items.filter((item) => {
    if (item.managedBy !== controller) return false;
    if (!item.id || !Number.isSafeInteger(item.generation) || item.generation < 1 ||
        !Number.isSafeInteger(item.expiresAt) || typeof item.active !== 'boolean' || seen.has(item.id)) {
      throw new Error('Invalid workspace inventory');
    }
    seen.add(item.id);
    return !item.active && item.expiresAt <= now;
  }).sort((a, b) => a.expiresAt - b.expiresAt || (a.id < b.id ? -1 : a.id === b.id ? 0 : 1))
    .slice(0, limit).map(({ id, generation }) => ({ id, generation }));
}
