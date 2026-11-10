import { reconcileRagIndex } from './ragIndexReconcile';

export function run(s: { old: Parameters<typeof reconcileRagIndex>[0]; snapshot: Parameters<typeof reconcileRagIndex>[1] }) {
  return reconcileRagIndex(s.old, s.snapshot);
}
