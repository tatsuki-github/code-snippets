type Scope = { tenant: string; image: string; policyRevision: number };
type Snapshot = Scope & { id: string; expiresAt: number; clean: boolean };

export function chooseSandboxRestore(snapshot: Snapshot | null, target: Scope, now: number) {
  if (!target.tenant || !/^sha256:[a-f0-9]{64}$/.test(target.image) || !Number.isSafeInteger(target.policyRevision) ||
      target.policyRevision < 1 || !Number.isSafeInteger(now)) throw new Error('Invalid snapshot scope');
  if (!snapshot || !snapshot.id || snapshot.tenant !== target.tenant || snapshot.image !== target.image ||
      snapshot.policyRevision !== target.policyRevision || snapshot.clean !== true ||
      !Number.isSafeInteger(snapshot.expiresAt) || snapshot.expiresAt <= now) return { source: 'clean_boot' };
  return { source: 'snapshot', snapshotId: snapshot.id };
}
