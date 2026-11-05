export type PendingNavigationLock = {
  id: string;
  message: string;
  active: boolean;
  /** 離脱確定時（ルート遷移・画面内操作）に呼ぶ。未指定なら何もしない */
  onForcedLeave?: () => void;
};

export type PendingNavigationRegistry = Map<string, PendingNavigationLock>;

export function upsertPendingNavigationLock(
  registry: PendingNavigationRegistry,
  lock: PendingNavigationLock,
): PendingNavigationRegistry {
  const next = new Map(registry);
  next.set(lock.id, lock);
  return next;
}

export function removePendingNavigationLock(
  registry: PendingNavigationRegistry,
  id: string,
): PendingNavigationRegistry {
  if (!registry.has(id)) {
    return registry;
  }
  const next = new Map(registry);
  next.delete(id);
  return next;
}

export function getActivePendingNavigationLocks(
  registry: PendingNavigationRegistry,
): PendingNavigationLock[] {
  return Array.from(registry.values()).filter((lock) => lock.active);
}

export function hasActivePendingNavigationLocks(registry: PendingNavigationRegistry): boolean {
  return getActivePendingNavigationLocks(registry).length > 0;
}

export function getPrimaryActivePendingNavigationLock(
  registry: PendingNavigationRegistry,
): PendingNavigationLock | undefined {
  return getActivePendingNavigationLocks(registry)[0];
}
