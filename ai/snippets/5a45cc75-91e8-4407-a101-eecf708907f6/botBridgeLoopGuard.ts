type Envelope = { root: string; hops: string[] };

export function guardBotBridge(envelope: Envelope, destination: string, allowed: ReadonlySet<string>, maxHops = 4) {
  if (!envelope.root || !destination || !Number.isSafeInteger(maxHops) || maxHops < 1 || maxHops > 20 ||
      !Array.isArray(envelope.hops) || envelope.hops.some((hop) => !hop) ||
      new Set(envelope.hops).size !== envelope.hops.length) throw new TypeError('Invalid bot bridge envelope');
  if (!allowed.has(destination)) return { kind: 'stop', reason: 'destination' } as const;
  if (envelope.hops.includes(destination) || envelope.hops.length >= maxHops) return { kind: 'stop', reason: 'loop' } as const;
  return { kind: 'forward', root: envelope.root, hops: [...envelope.hops, destination] } as const;
}
