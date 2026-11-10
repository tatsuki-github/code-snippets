type Failure = { accepted: 'yes' | 'no' | 'unknown'; emitted: number; kind: 'transient' | 'rate-limit' | 'auth' | 'policy' };

export function planChatProviderFailover(failure: Failure, remainingMs: number, alternativeReady: boolean) {
  if (!['yes', 'no', 'unknown'].includes(failure.accepted) || !['transient', 'rate-limit', 'auth', 'policy'].includes(failure.kind) ||
      !Number.isSafeInteger(failure.emitted) || failure.emitted < 0 || !Number.isSafeInteger(remainingMs) || remainingMs < 0 ||
      typeof alternativeReady !== 'boolean') throw new TypeError('Invalid provider failure');
  if (failure.emitted > 0) return { kind: 'stop', reason: 'partial-output' } as const;
  if (failure.accepted !== 'no') return { kind: 'stop', reason: 'request-state-unknown-or-accepted' } as const;
  if (failure.kind === 'auth' || failure.kind === 'policy') return { kind: 'stop', reason: failure.kind } as const;
  return alternativeReady && remainingMs >= 1000 ? { kind: 'fallback' } as const : { kind: 'stop', reason: 'no-capacity' } as const;
}
