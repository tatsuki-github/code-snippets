type Binding = { tenant: string; connector: string; action: string; origin: string; reference: string; expiresAt: number };

export function resolveAgentConnectorSecret(
  bindings: Binding[], request: { tenant: string; connector: string; action: string; url: string }, now: number,
) {
  const url = new URL(request.url);
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || !Number.isSafeInteger(now)) {
    throw new Error('Invalid connector destination');
  }
  const matches = bindings.filter((binding) => binding.tenant === request.tenant && binding.connector === request.connector &&
    binding.action === request.action && binding.origin === url.origin && binding.expiresAt > now);
  if (!request.tenant || !request.connector || !request.action || matches.length !== 1 ||
      !Number.isSafeInteger(matches[0].expiresAt) || !/^[A-Za-z0-9][A-Za-z0-9/_-]{0,127}$/.test(matches[0].reference)) {
    throw new Error('No unique active connector binding');
  }
  return { origin: url.origin, reference: matches[0].reference };
}
