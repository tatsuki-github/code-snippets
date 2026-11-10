type Effect = { id: string; undo: string | null; compensation?: 'succeeded' | 'unknown' | 'running' };

export function nextWorkflowCompensation(completed: readonly Effect[]) {
  const ids = new Set<string>();
  for (const effect of completed) {
    if (!effect.id || ids.has(effect.id) || (effect.undo !== null && !effect.undo) ||
        (effect.compensation !== undefined && !['succeeded', 'unknown', 'running'].includes(effect.compensation))) {
      throw new TypeError('Invalid workflow compensation ledger');
    }
    ids.add(effect.id);
  }
  for (let index = completed.length - 1; index >= 0; index--) {
    const effect = completed[index];
    if (effect.compensation === 'succeeded') continue;
    if (effect.compensation || !effect.undo) return { kind: 'review', effect: effect.id } as const;
    return { kind: 'compensate', effect: effect.id, operation: effect.undo } as const;
  }
  return { kind: 'done' } as const;
}
