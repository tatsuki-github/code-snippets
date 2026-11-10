type Promotion = { expected: string | null; current: string | null; candidate: string; verified: string; target: string };

export function planImagePromotion(request: Promotion) {
  const valid = (digest: unknown) => typeof digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(digest);
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(request.target) || !valid(request.candidate) ||
      !valid(request.verified) || [request.expected, request.current].some((value) => value !== null && !valid(value))) {
    throw new Error('Invalid image promotion');
  }
  if (request.candidate !== request.verified) return { status: 'unverified' };
  if (request.current === request.candidate) return { status: 'already_promoted' };
  if (request.current !== request.expected) return { status: 'conflict' };
  return { status: 'ready', target: request.target, compare: request.expected, digest: request.candidate };
}
