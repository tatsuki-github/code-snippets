export function nextRegistryTagPage(base: string, reference: string | null, visited: readonly string[]) {
  const current = new URL(base);
  if (current.protocol !== 'https:' || current.username || current.password ||
      !/^\/v2\/(?:[a-z0-9][a-z0-9._-]*\/)+tags\/list$/.test(current.pathname)) throw new Error('Invalid registry base URL');
  if (reference === null) return null;
  const next = new URL(reference, current);
  if (next.origin !== current.origin || next.pathname !== current.pathname || next.username || next.password ||
      next.hash || !next.searchParams.get('last') || [...next.searchParams.keys()].some((key) => !['last', 'n'].includes(key)) ||
      next.searchParams.getAll('last').length !== 1 || next.searchParams.getAll('n').length > 1) {
    throw new Error('Invalid registry page scope');
  }
  next.searchParams.sort();
  const prior = [current.href, ...visited].map((url) => {
    const parsed = new URL(url);
    parsed.searchParams.sort();
    return parsed.href;
  });
  if (prior.includes(next.href)) throw new Error('Registry pagination cycle');
  return next.href;
}
