import { thumbprintPublicJwk } from './jwkPublicThumbprint';

export function run(s: { keys: Record<string, unknown>[] }) {
  return Promise.all(s.keys.map(thumbprintPublicJwk));
}
