import { chooseSandboxRestore } from './microvmSnapshotRestoreApproval';

export function run(s: { snapshot: Parameters<typeof chooseSandboxRestore>[0]; target: Parameters<typeof chooseSandboxRestore>[1]; now: number }) {
  return chooseSandboxRestore(s.snapshot, s.target, s.now);
}
