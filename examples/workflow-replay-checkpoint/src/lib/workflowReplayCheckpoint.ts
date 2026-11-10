import { topoOrder, type StepDef } from './workflowDag';

type Saved = { definition: string; completed: { id: string; attempt: number; digest: string }[] };

export function resumeWorkflowCheckpoint(steps: readonly StepDef[], version: string, saved: Saved, verifiedDigests: ReadonlyMap<string, string>) {
  const order = topoOrder(steps);
  const byId = new Map(steps.map((step) => [step.id, step]));
  if (!version || saved.definition !== version) throw new TypeError('Workflow definition version mismatch');
  const done = new Map<string, Saved['completed'][number]>();
  for (const item of saved.completed) {
    if (!byId.has(item.id) || done.has(item.id) || !Number.isSafeInteger(item.attempt) || item.attempt < 1 ||
        !/^sha256:[a-f0-9]{64}$/.test(item.digest)) throw new TypeError('Invalid workflow checkpoint entry');
    if (verifiedDigests.get(item.id) !== item.digest) throw new TypeError('Checkpoint artifact digest mismatch');
    done.set(item.id, item);
  }
  for (const id of done.keys()) {
    if (byId.get(id)!.needs.some((dep) => !done.has(dep))) throw new TypeError('Checkpoint has incomplete dependencies');
  }
  return { reuse: order.flatMap((id) => done.has(id) ? [done.get(id)!] : []),
    remaining: order.filter((id) => !done.has(id)),
    ready: order.filter((id) => !done.has(id) && byId.get(id)!.needs.every((dep) => done.has(dep))) };
}
