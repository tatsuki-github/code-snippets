export type PriorityCommand = { priority: number; value: number | null };

export function simulateBacnetPriorities(initial: readonly (number | null)[], fallback: number, commands: readonly PriorityCommand[]) {
  const valid = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value));
  if (initial.length !== 16 || Array.from(initial).some((value) => !valid(value)) || !Number.isFinite(fallback)) {
    throw new TypeError('Invalid BACnet priority array');
  }
  const slots = [...initial];
  return commands.map(({ priority, value }) => {
    if (!Number.isInteger(priority) || priority < 1 || priority > 16 || priority === 6 || !valid(value)) {
      throw new TypeError('Invalid BACnet command');
    }
    slots[priority - 1] = value;
    const active = slots.findIndex((entry) => entry !== null);
    return active === -1 ? { priority: null, value: fallback } : { priority: active + 1, value: slots[active] };
  });
}
