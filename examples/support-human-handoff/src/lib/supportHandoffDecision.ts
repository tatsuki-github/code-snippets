type Intake = { humanRequested: boolean; sensitiveAction: boolean; evidence: boolean; confidence: number; failedAttempts: number };

export function decideSupportHandoff(input: Intake) {
  if (![input.humanRequested, input.sensitiveAction, input.evidence].every((value) => typeof value === 'boolean') ||
      !Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1 ||
      !Number.isSafeInteger(input.failedAttempts) || input.failedAttempts < 0) throw new TypeError('Invalid handoff input');
  if (input.sensitiveAction) return { route: 'human', priority: 'high', reason: 'sensitive-action' } as const;
  if (input.humanRequested) return { route: 'human', priority: 'normal', reason: 'requested' } as const;
  if (input.failedAttempts >= 2) return { route: 'human', priority: 'normal', reason: 'repeated-failure' } as const;
  if (!input.evidence || input.confidence < 0.8) return { route: 'clarify', priority: 'normal', reason: 'insufficient-evidence' } as const;
  return { route: 'bot', priority: 'normal', reason: 'evidence' } as const;
}
