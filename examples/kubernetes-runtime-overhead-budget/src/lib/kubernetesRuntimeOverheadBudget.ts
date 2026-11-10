type Resource = { millicpu: number; memoryMiB: number };

export function sandboxPodCapacity(containers: Resource[], overhead: Resource, available: Resource & { pods: number }) {
  if (!containers.length || ![...containers, overhead, available].every((item) =>
    [item.millicpu, item.memoryMiB].every((value) => Number.isSafeInteger(value) && value >= 0)) ||
    !Number.isSafeInteger(available.pods) || available.pods < 0) throw new RangeError('Invalid Pod resource snapshot');
  const cpu = containers.reduce((sum, item) => sum + item.millicpu, overhead.millicpu);
  const memory = containers.reduce((sum, item) => sum + item.memoryMiB, overhead.memoryMiB);
  if (!Number.isSafeInteger(cpu) || !Number.isSafeInteger(memory) || cpu < 1 || memory < 1) throw new RangeError('Invalid Pod request total');
  return { perPod: { millicpu: cpu, memoryMiB: memory },
    parallel: Math.min(available.pods, Math.floor(available.millicpu / cpu), Math.floor(available.memoryMiB / memory)) };
}
