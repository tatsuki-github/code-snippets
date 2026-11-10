type Call = { id: string; accesses: { resource: string; mode: 'read' | 'write' }[] };

export function scheduleAgentToolLayers(calls: readonly Call[]) {
  if (calls.length > 100) throw new RangeError('Agent call layer limit exceeded');
  const known = new Set<string>(), lastWrite = new Map<string, number>(), lastAccess = new Map<string, number>();
  const layers: string[][] = [];
  for (const call of calls) {
    if (!call.id || known.has(call.id) || !call.accesses.length) throw new TypeError('Invalid agent layer call');
    known.add(call.id);
    let layer = 0;
    const resources = new Set<string>();
    for (const access of call.accesses) {
      if (!access.resource || resources.has(access.resource) || !['read', 'write'].includes(access.mode)) {
        throw new TypeError('Invalid agent resource access');
      }
      resources.add(access.resource);
      const blockers = access.mode === 'write' ? lastAccess : lastWrite;
      layer = Math.max(layer, (blockers.get(access.resource) ?? -1) + 1);
    }
    (layers[layer] ??= []).push(call.id);
    for (const access of call.accesses) {
      lastAccess.set(access.resource, Math.max(lastAccess.get(access.resource) ?? -1, layer));
      if (access.mode === 'write') lastWrite.set(access.resource, layer);
    }
  }
  return layers;
}
