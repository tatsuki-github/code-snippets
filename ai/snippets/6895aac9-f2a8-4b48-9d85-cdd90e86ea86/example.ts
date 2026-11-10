import { nextRegistryTagPage } from './registryTagPaginationOrigin';

export function run(s: { base: string; reference: string | null; visited: string[] }) {
  return nextRegistryTagPage(s.base, s.reference, s.visited);
}
