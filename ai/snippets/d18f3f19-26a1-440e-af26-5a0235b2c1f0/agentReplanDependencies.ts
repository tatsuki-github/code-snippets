import { downstream, topoOrder, type StepDef } from './workflowDag';

export function planAgentDependencyRefresh(steps: readonly StepDef[], changed: readonly string[], completed: readonly string[]) {
  const order = topoOrder(steps);
  const known = new Set(order);
  if (!changed.length || new Set(changed).size !== changed.length ||
      new Set(completed).size !== completed.length || [...changed, ...completed].some((id) => !known.has(id))) {
    throw new TypeError('Invalid agent plan revision');
  }
  const refresh = new Set(changed.flatMap((id) => [id, ...downstream(steps, id)]));
  const done = new Set(completed);
  for (const step of steps) {
    if (done.has(step.id) && step.needs.some((id) => !done.has(id))) throw new TypeError('Incomplete agent result dependencies');
  }
  return { invalidate: order.filter((id) => done.has(id) && refresh.has(id)),
    reuse: order.filter((id) => done.has(id) && !refresh.has(id)),
    refresh: order.filter((id) => refresh.has(id)) };
}
