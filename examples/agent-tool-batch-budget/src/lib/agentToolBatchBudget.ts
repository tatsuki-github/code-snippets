type Call = { id: string; tool: string };
type Cost = { tool: string; units: number };

export function planAgentToolBatch(calls: readonly Call[], costs: readonly Cost[], budget: { calls: number; units: number }) {
  const valid = (n: number) => Number.isSafeInteger(n) && n >= 0;
  if (!valid(budget.calls) || !valid(budget.units) || !calls.length || calls.length > 100) throw new TypeError('Invalid agent tool budget');
  const rates = new Map(costs.map(({ tool, units }) => [tool, units]));
  if (rates.size !== costs.length || costs.some(({ tool, units }) => !tool || !valid(units))) throw new TypeError('Invalid agent tool costs');
  const ids = new Set<string>();
  let units = 0;
  for (const call of calls) {
    const cost = rates.get(call.tool);
    if (!call.id || ids.has(call.id) || cost === undefined) throw new TypeError('Invalid agent tool call batch');
    ids.add(call.id);
    units += cost;
  }
  if (!Number.isSafeInteger(units)) throw new RangeError('Agent tool budget overflow');
  if (calls.length > budget.calls || units > budget.units) return { kind: 'hold', calls: calls.length, units } as const;
  return { kind: 'reserve', calls: calls.length, units, remaining: { calls: budget.calls - calls.length, units: budget.units - units } } as const;
}
