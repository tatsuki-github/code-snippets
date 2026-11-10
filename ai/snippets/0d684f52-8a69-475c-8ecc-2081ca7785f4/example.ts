import { checkContainerRelease } from './containerReleaseProvenanceGate';

export function run(s: { digest: string; evidence: Parameters<typeof checkContainerRelease>[1]; builders: string[]; now: number; maxAge: number }) {
  return checkContainerRelease(s.digest, s.evidence, s.builders, s.now, s.maxAge);
}
